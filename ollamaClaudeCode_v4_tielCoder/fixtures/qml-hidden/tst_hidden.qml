import QtQuick
import QtTest
import Cart

TestCase {
    name: "Hidden"
    Component { id: cartC; CartModel {} }
    Component { id: viewC; CartView {} }
    function cart() { return createTemporaryObject(cartC, null) }

    function test_01_format_groups() {
        compare(Money.formatCents(123456), "1,234.56")
        compare(Money.formatCents(100000000), "1,000,000.00")
    }
    function test_02_format_zero_negative() {
        compare(Money.formatCents(0), "0.00")
        compare(Money.formatCents(-5), "-0.05")
        compare(Money.formatCents(-123456), "-1,234.56")
    }
    function test_03_format_rounds() {
        compare(Money.formatCents(1234.6), "12.35")
        compare(Money.formatCents(99.4), "0.99")
    }
    function test_04_same_sku_merges() {
        var c = cart()
        c.addItem("A1", "Apple", 120, 2)
        verify(c.addItem("A1", "Other name", 999, 3))
        compare(c.items.count, 1)
        compare(c.items.get(0).qty, 5)
        compare(c.items.get(0).priceCents, 120)
        compare(c.subtotalCents, 600)
    }
    function test_05_add_rejects_bad_input() {
        var c = cart()
        verify(!c.addItem("A1", "Apple", 120, 0))
        verify(!c.addItem("A1", "Apple", 120, 1.5))
        verify(!c.addItem("A1", "Apple", -1))
        verify(!c.addItem("A1", "Apple", 12.5))
        compare(c.items.count, 0)
        compare(c.count, 0)
    }
    function test_06_set_quantity_zero_removes() {
        var c = cart()
        c.addItem("A1", "Apple", 120, 2); c.addItem("B1", "Bread", 250)
        verify(c.setQuantity("A1", 0))
        compare(c.items.count, 1)
        compare(c.count, 1)
        compare(c.subtotalCents, 250)
    }
    function test_07_set_quantity_rejects() {
        var c = cart()
        c.addItem("A1", "Apple", 120, 2)
        verify(!c.setQuantity("ZZ", 1))
        verify(!c.setQuantity("A1", -1))
        verify(!c.setQuantity("A1", 2.5))
        compare(c.count, 2)
    }
    function test_08_remove_and_clear() {
        var c = cart()
        c.addItem("A1", "Apple", 120, 2); c.addItem("B1", "Bread", 250)
        verify(!c.removeItem("ZZ"))
        verify(c.removeItem("A1"))
        compare(c.count, 1)
        c.applyCoupon("SAVE10")
        c.clear()
        compare(c.items.count, 0)
        compare(c.count, 0)
        compare(c.totalCents, 0)
        compare(c.coupon, "")
    }
    function test_09_coupon_case_insensitive() {
        var c = cart()
        c.addItem("W1", "Wine", 2000)
        verify(c.applyCoupon("save10"))
        compare(c.coupon, "SAVE10")
        compare(c.totalCents, 1800)
    }
    function test_10_unknown_coupon_keeps_active() {
        var c = cart()
        c.addItem("W1", "Wine", 2000)
        c.applyCoupon("SAVE10")
        verify(!c.applyCoupon("BOGUS"))
        compare(c.coupon, "SAVE10")
        compare(c.totalCents, 1800)
    }
    function test_11_flat5_floor_at_zero() {
        var c = cart()
        c.addItem("G1", "Gum", 300)
        verify(c.applyCoupon("FLAT5"))
        compare(c.totalCents, 0)
        c.addItem("W1", "Wine", 2000)
        compare(c.totalCents, 1800)
        verify(c.applyCoupon("SAVE10"))
        compare(c.coupon, "SAVE10")
        compare(c.totalCents, 2070)
    }
    function test_12_discount_follows_subtotal() {
        var c = cart()
        c.addItem("W1", "Wine", 1000)
        c.applyCoupon("SAVE10")
        c.setQuantity("W1", 3)
        compare(c.discountCents, 300)
        compare(c.totalCents, 2700)
    }
    function test_13_view_count_label() {
        var c = cart()
        var v = createTemporaryObject(viewC, null, { cart: c })
        compare(findChild(v, "countLabel").text, "0 items")
        c.addItem("A1", "Apple", 120)
        compare(findChild(v, "countLabel").text, "1 item")
        c.setQuantity("A1", 4)
        compare(findChild(v, "countLabel").text, "4 items")
        compare(findChild(v, "totalLabel").text, "Total: 4.80")
    }
    function test_14_view_checkout_enabled() {
        var c = cart()
        var v = createTemporaryObject(viewC, null, { cart: c })
        verify(!findChild(v, "checkout").enabled)
        c.addItem("A1", "Apple", 120)
        verify(findChild(v, "checkout").enabled)
        c.removeItem("A1")
        verify(!findChild(v, "checkout").enabled)
    }
}
