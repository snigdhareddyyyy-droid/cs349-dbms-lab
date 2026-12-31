import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { apiCall } from '../utils/api';

interface Address {
  street: string;
  city: string;
  state: string;
  pincode: string;
}

export default function Checkout() {
    const router = useRouter();
    const [address, setAddress] = useState<Address>({
        street: '',
        city: '',
        state: '',
        pincode: '',
    });
    const [loading, setLoading] = useState(false);

    const handleInputChange = (field: keyof Address, value: string) => {
        setAddress(prev => ({
            ...prev,
            [field]: value
        }));
    };

    const placeOrder = async () => {
        if (!address.street || !address.city || !address.state || !address.pincode) {
            Alert.alert('Error', 'Please fill in all fields');
            return;
        }
        if (!/^[0-9]{6}$/.test(address.pincode)) {
            Alert.alert('Error', 'Pincode must have 6 digits');
            return;
        }

        setLoading(true);
        try {
            const data = await apiCall('/place-order', {
                method: 'POST',
                body: { address },
            });
            Alert.alert('Success', `Order #${data.orderId} placed!`);
            router.replace('/(tabs)');
        } catch (error: any) {
            Alert.alert('Could not place order', error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.container}>
            <Stack.Screen options={{ title: 'Checkout', headerShown: true, headerBackTitle: 'Back' }} />
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.keyboardView}
            >
                <ScrollView contentContainerStyle={styles.scrollContainer}>
                    <Text style={styles.title}>Shipping Address</Text>

                    <View style={styles.inputContainer}>
                        <TextInput
                            style={styles.input}
                            placeholder="Street"
                            value={address.street}
                            onChangeText={(text) => handleInputChange('street', text)}
                            autoCapitalize="words"
                        />
                    
                        <TextInput
                            style={styles.input}
                            placeholder="City"
                            value={address.city}
                            onChangeText={(text) => handleInputChange('city', text)}
                            autoCapitalize="words"
                        />
                    </View>

                    <View style={styles.row}>
                        <TextInput
                            style={styles.halfInput}
                            placeholder="State"
                            value={address.state}
                            onChangeText={(text) => handleInputChange('state', text)}
                            autoCapitalize="words"
                        />
            
                        <TextInput
                            style={styles.halfInput}
                            placeholder="Pincode"
                            value={address.pincode}
                            onChangeText={(text) => handleInputChange('pincode', text)}
                            keyboardType="number-pad"
                            maxLength={6}
                        />
                    </View>
                    
                    <TouchableOpacity style={styles.button} onPress={placeOrder} disabled={loading}>
                        <Text style={styles.buttonText}>{loading ? 'Placing Order...' : 'Place Order'}</Text>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    keyboardView: {
        flex: 1,
    },
    scrollContainer: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: 20,
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        marginBottom: 40,
        textAlign: 'center',
        color: '#333',
    },
    inputContainer: {
        marginBottom: 20,
    },
    input: {
        backgroundColor: '#f5f5f5',
        padding: 15,
        borderRadius: 10,
        marginBottom: 15,
        borderWidth: 1,
        borderColor: '#e0e0e0',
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
    row: {
        flexDirection: 'row',
        gap: 10,
    },
    halfInput: {
        flex: 1,
        backgroundColor: '#f5f5f5',
        padding: 15,
        borderRadius: 10,
        marginBottom: 15,
        borderWidth: 1,
        borderColor: '#e0e0e0',
    }
});
