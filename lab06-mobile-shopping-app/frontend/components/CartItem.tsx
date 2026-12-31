import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

export interface CartItemData {
  item_id: string | number;
  product_id: string | number;
  name: string;
  price: string; // NUMERIC columns arrive as strings
  quantity: number;
  stock_quantity: number;
}

interface CartItemProps {
    item: CartItemData;
    onUpdateQuantity: (id: string | number, quantity: number) => void;
}

const CartItem: React.FC<CartItemProps> = ({ item, onUpdateQuantity }) => {
    return (
        <View style={styles.card}>
            <View style={styles.content}>
                <Text style={styles.productName}>{item.name}</Text>
                <Text style={styles.price}>₹{item.price}</Text>
                
                <View style={styles.actionContainer}>
                    <View style={styles.quantityContainer}>
                        <TouchableOpacity
                            onPress={() => onUpdateQuantity(item.product_id, Math.max(0, item.quantity - 1))}
                            style={styles.qtyButton}
                        >
                            <Text style={styles.qtyButtonText}>-</Text>
                        </TouchableOpacity>

                        <Text style={styles.qtyText}>{item.quantity}</Text>

                        <TouchableOpacity
                            onPress={() => onUpdateQuantity(item.product_id, item.quantity + 1)}
                            style={styles.qtyButton}
                        >
                            <Text style={styles.qtyButtonText}>+</Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.total}>
                        Total: ₹{(Number(item.price) * item.quantity).toFixed(2)}
                    </Text>
                </View>

            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#fff',
        padding: 15,
        borderRadius: 15,
        marginBottom: 15,
        flexDirection: 'row',
        // Shadow props: iOS specific (shadowColor, shadowOffset, etc.)
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        // Elevation: Android specific way to create shadows/depth
        elevation: 3,
    },
    content: {
        flex: 1,
        justifyContent: 'space-between',
    },
    productName: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 5,
    },
    price: {
        fontSize: 16,
        color: '#007AFF',
        fontWeight: '600',
        marginBottom: 2,
    },
    actionContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    quantityContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f0f0f0',
        borderRadius: 8,
    },
    qtyButton: {
        paddingHorizontal: 15,
        paddingVertical: 8,
    },
    qtyButtonText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#007AFF',
    },
    qtyText: {
        fontSize: 16,
        fontWeight: '600',
        marginHorizontal: 10,
        minWidth: 20,
        textAlign: 'center',
    },
    total: {
        marginTop: 5,
        fontSize: 14,
        fontWeight: '600',
        color: '#333'
    },
});

export default CartItem;
