import QtQuick
import QtTest
import Cart

TestCase {
    name: "Cart"
    Component { id: cartC; CartModel {} }
    Component { id: viewC; CartView {} }

    function test_format() {
        compare(Money.formatCents(1234), "12.34")
        compare(Money.formatCents(5), "0.05")
    }
    function test_add() {
        var c = createTemporaryObject(cartC, null)
        verify(c.addItem("A1", "Apple", 120, 2))
        verify(c.addItem("B1", "Bread", 250))
        compare(c.count, 3)
        compare(c.subtotalCents, 490)
    }
    function test_save10() {
        var c = createTemporaryObject(cartC, null)
        c.addItem("W1", "Wine", 1999)
        verify(c.applyCoupon("SAVE10"))
        compare(c.discountCents, 199)
        compare(c.totalCents, 1800)
    }
    function test_set_quantity() {
        var c = createTemporaryObject(cartC, null)
        c.addItem("A1", "Apple", 120)
        verify(c.setQuantity("A1", 5))
        compare(c.count, 5)
        compare(c.subtotalCents, 600)
    }
    function test_view_total() {
        var c = createTemporaryObject(cartC, null)
        var v = createTemporaryObject(viewC, null, { cart: c })
        c.addItem("A1", "Apple", 1234)
        compare(findChild(v, "totalLabel").text, "Total: 12.34")
    }
}
