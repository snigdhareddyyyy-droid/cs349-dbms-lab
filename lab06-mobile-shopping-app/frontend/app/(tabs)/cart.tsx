import React, { useCallback, useState } from 'react';
import { View, Text, KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import CartItem, { CartItemData } from '../../components/CartItem';
import { apiCall } from '../../utils/api';

export default function Cart() {
    const router = useRouter();
    const [cartItems, setCartItems] = useState<CartItemData[]>([]);
    const [loading, setLoading] = useState(false);

    useFocusEffect(
        useCallback(() => {
            fetchCart();
        }, [])
    );

    const fetchCart = async () => {
        setLoading(true);
        try {
            const cartData = await apiCall('/display-cart');
            setCartItems(cartData.cart);
        } catch (error: any) {
            Alert.alert('Could not load the cart', error.message);
        } finally {
            setLoading(false);
        }
    };

    // Derived from the items, so it can never disagree with them.
    const totalPrice = cartItems.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);

    const handleUpdateQuantity = async (productId: string | number, newQuantity: number) => {
        try {
            if (newQuantity === 0) {
                await apiCall('/remove-from-cart', {
                    method: 'POST',
                    body: { product_id: productId },
                    silent: true
                });
            } else {
                await apiCall('/add-to-cart', {
                    method: 'POST',
                    body: { product_id: productId, quantity: newQuantity },
                    silent: true
                });
            }

            setCartItems(prev => newQuantity === 0
                ? prev.filter(item => item.product_id !== productId)
                : prev.map(item => item.product_id === productId
                    ? { ...item, quantity: newQuantity }
                    : item));
        } catch (error: any) {
            Alert.alert('Could not update the cart', error.message);
        }
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#007AFF" />
            </View>
        );
    }
    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <Text style={styles.title}>My Cart</Text>

                {cartItems.length === 0 ? (
                    <View style={{ padding: 20 }}>
                        <Text style={{ fontSize: 18, fontWeight: '600', marginBottom: 10 }}>No Items in Cart</Text>
                    </View>
                ) : (
                    <FlatList
                    data={cartItems}
                    renderItem={({ item }) => (
                        <CartItem
                            item={item}
                            onUpdateQuantity={handleUpdateQuantity}
                        />
                    )}
                    keyExtractor={(item) => item.product_id.toString()}
                    contentContainerStyle={styles.list}
                />
                )}

                <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
                    <Text style={{ fontSize: 18, fontWeight: '600', marginBottom: 10, marginTop: 10}}>
                        Total Price: ₹{totalPrice.toFixed(2)}
                    </Text>

                    <TouchableOpacity
                        style={styles.button}
                        onPress={() => router.push('/checkout')}
                        disabled={cartItems.length === 0}
                    >
                        <Text style={styles.buttonText}>Checkout</Text>
                    </TouchableOpacity>
                </View>
                
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 10,
    },
    searchContainer: {
        paddingHorizontal: 20,
        paddingBottom: 10,
    },
    searchInput: {
        backgroundColor: '#fff',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e0e0e0',
        fontSize: 16,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    list: {
        padding: 15,
        paddingBottom: 100, // Padding inside the scroll view, useful to avoid content being hidden behind bottom navigation
    },
    button: {
        backgroundColor: '#007AFF',
        padding: 15,
        borderRadius: 10,
        alignItems: 'center',
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
});
