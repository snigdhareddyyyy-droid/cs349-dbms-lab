const express = require('express');
const session = require('express-session');
const { Pool } = require('pg');
require('dotenv').config({ quiet: true });

const PORT = process.env.PORT || 3000;
const MAX_CREDITS = 24;

const pool = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

const app = express();
app.use(express.urlencoded({ extended: true }));
app.set('view engine', 'ejs');
app.use(session({
    secret: process.env.SESSION_SECRET || 'dev_only_secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax' }
}));

// ---------------- Helpers ----------------

function requireRole(role) {
    return (req, res, next) => {
        if (req.session.user?.role === role) return next();
        res.redirect('/login');
    };
}

const isStudent = requireRole('student');
const isInstructor = requireRole('instructor');

// Run fn inside one transaction: commit if it returns, roll back if it throws.
async function withTransaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

async function getTotalCredits(client, studentId) {
    const { rows } = await client.query(
        `SELECT COALESCE(SUM(c.credits), 0)::int AS total
         FROM Registrations r JOIN Courses c USING (course_id)
         WHERE r.student_id = $1`,
        [studentId]
    );
    return rows[0].total;
}

async function teachesCourse(userId, courseId) {
    const { rowCount } = await pool.query(
        'SELECT 1 FROM Courses WHERE course_id = $1 AND instructor_id = $2',
        [courseId, userId]
    );
    return rowCount > 0;
}

const coursePage = (courseId) => `/instructor/course/${encodeURIComponent(courseId)}`;

// ---------------- Authentication ----------------

app.get('/', (req, res) => res.redirect('/login'));

app.get('/login', (req, res) => {
    res.render('login', { query: req.query });
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    const { rows } = await pool.query(
        `SELECT user_id, role, full_name FROM Users
         WHERE username = $1 AND password = crypt($2, password)`,
        [username, password]
    );
    if (rows.length === 0) {
        return res.redirect('/login?error=invalid_credentials');
    }

    const user = rows[0];
    req.session.user = { id: user.user_id, role: user.role, name: user.full_name };
    res.redirect(`/${user.role}/dashboard`);
});

app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login'));
});

// ---------------- Student ----------------

app.get('/student/dashboard', isStudent, async (req, res) => {
    const studentId = req.session.user.id;

    const registered = await pool.query(
        `SELECT c.course_id, c.course_name, c.credits, c.slot
         FROM Registrations r JOIN Courses c USING (course_id)
         WHERE r.student_id = $1
         ORDER BY c.slot, c.course_id`,
        [studentId]
    );
    const available = await pool.query(
        `SELECT c.course_id, c.course_name, c.credits, c.slot, c.capacity,
                (SELECT COUNT(*) FROM Registrations r WHERE r.course_id = c.course_id) AS enrolled
         FROM Courses c
         WHERE NOT EXISTS (
             SELECT 1 FROM Registrations r
             WHERE r.course_id = c.course_id AND r.student_id = $1
         )
         ORDER BY c.slot, c.course_id`,
        [studentId]
    );

    res.render('student_dashboard', {
        user: req.session.user,
        query: req.query,
        registered: registered.rows,
        available: available.rows,
        totalCredits: await getTotalCredits(pool, studentId),
        maxCredits: MAX_CREDITS
    });
});

app.post('/student/register', isStudent, async (req, res) => {
    const studentId = req.session.user.id;
    const { course_id } = req.body;

    const error = await withTransaction(async (client) => {
        // Lock the student and the course, so that two simultaneous requests
        // cannot both pass the credit check or both take the last seat.
        await client.query('SELECT 1 FROM Users WHERE user_id = $1 FOR UPDATE', [studentId]);
        const { rows } = await client.query(
            'SELECT slot, credits, capacity FROM Courses WHERE course_id = $1 FOR UPDATE',
            [course_id]
        );
        if (rows.length === 0) return 'course_not_found';
        const course = rows[0];

        const current = await client.query(
            `SELECT c.course_id, c.slot
             FROM Registrations r JOIN Courses c USING (course_id)
             WHERE r.student_id = $1`,
            [studentId]
        );
        if (current.rows.some((r) => r.course_id === course_id)) return 'already_registered';
        if (current.rows.some((r) => r.slot === course.slot)) return 'slot_clash';

        if (await getTotalCredits(client, studentId) + course.credits > MAX_CREDITS) {
            return 'credit_limit_exceeded';
        }

        const seats = await client.query(
            'SELECT COUNT(*)::int AS enrolled FROM Registrations WHERE course_id = $1',
            [course_id]
        );
        if (seats.rows[0].enrolled >= course.capacity) return 'course_full';

        await client.query(
            'INSERT INTO Registrations (student_id, course_id) VALUES ($1, $2)',
            [studentId, course_id]
        );
        return null;
    });

    res.redirect(`/student/dashboard?${error ? `error=${error}` : 'success=registered'}`);
});

app.post('/student/drop', isStudent, async (req, res) => {
    const { rowCount } = await pool.query(
        'DELETE FROM Registrations WHERE student_id = $1 AND course_id = $2',
        [req.session.user.id, req.body.course_id]
    );
    res.redirect(`/student/dashboard?${rowCount ? 'success=course_dropped' : 'error=not_registered'}`);
});

// ---------------- Instructor ----------------

app.get('/instructor/dashboard', isInstructor, async (req, res) => {
    const { rows } = await pool.query(
        `SELECT c.course_id, c.course_name, c.slot, c.credits, c.capacity,
                COUNT(r.student_id) AS enrolled
         FROM Courses c LEFT JOIN Registrations r USING (course_id)
         WHERE c.instructor_id = $1
         GROUP BY c.course_id
         ORDER BY c.course_id`,
        [req.session.user.id]
    );
    res.render('instructor_dashboard', { user: req.session.user, query: req.query, courses: rows });
});

app.get('/instructor/course/:id', isInstructor, async (req, res) => {
    const courseId = req.params.id;
    if (!await teachesCourse(req.session.user.id, courseId)) {
        return res.redirect('/instructor/dashboard?error=not_your_course');
    }

    const { rows } = await pool.query(
        `SELECT u.user_id, u.username, u.full_name
         FROM Registrations r JOIN Users u ON u.user_id = r.student_id
         WHERE r.course_id = $1
         ORDER BY u.username`,
        [courseId]
    );
    res.render('instructor_course', { query: req.query, courseId, students: rows });
});

// An instructor may exceed a student's credit limit, but gets a warning.
app.post('/instructor/add-student', isInstructor, async (req, res) => {
    const { student_username, course_id } = req.body;
    if (!await teachesCourse(req.session.user.id, course_id)) {
        return res.redirect('/instructor/dashboard?error=not_your_course');
    }

    const outcome = await withTransaction(async (client) => {
        const { rows } = await client.query(
            `SELECT user_id FROM Users
             WHERE username = $1 AND role = 'student' FOR UPDATE`,
            [student_username]
        );
        if (rows.length === 0) return 'error=student_not_found';

        const { rowCount } = await client.query(
            `INSERT INTO Registrations (student_id, course_id) VALUES ($1, $2)
             ON CONFLICT (student_id, course_id) DO NOTHING`,
            [rows[0].user_id, course_id]
        );
        if (rowCount === 0) return 'error=student_already_registered';

        const total = await getTotalCredits(client, rows[0].user_id);
        return `success=student_added${total > MAX_CREDITS ? '&warning=credit_limit_exceeded' : ''}`;
    });

    res.redirect(`${coursePage(course_id)}?${outcome}`);
});

app.post('/instructor/remove-student', isInstructor, async (req, res) => {
    const { student_id, course_id } = req.body;
    if (!await teachesCourse(req.session.user.id, course_id)) {
        return res.redirect('/instructor/dashboard?error=not_your_course');
    }

    const { rowCount } = await pool.query(
        'DELETE FROM Registrations WHERE student_id = $1 AND course_id = $2',
        [student_id, course_id]
    );
    res.redirect(`${coursePage(course_id)}?${rowCount ? 'success=student_removed' : 'error=not_registered'}`);
});

// Express 5 forwards rejected async handlers here.
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).send('Something went wrong. Please try again.');
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
