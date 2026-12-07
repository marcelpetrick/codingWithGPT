// CartModel: the items of a shopping cart. Prices are integers in cents.
//
// items          a ListModel with one entry per SKU, roles: sku, name, priceCents, qty
// count          the number of pieces (the sum of qty)
// subtotalCents  the sum of priceCents * qty
// discountCents  the discount of the active coupon (0 without one); it follows the subtotal
// totalCents     subtotalCents - discountCents
// coupon         the active coupon code in upper case, or "" if there is none
// All of these update when the cart changes, so bindings to them stay correct.
//
// addItem(sku, name, priceCents, qty)  qty is optional, default 1. Adds qty pieces.
//     If the SKU is already in the cart, only its qty grows (name and price stay).
//     Returns false and changes nothing if qty is not an integer >= 1 or priceCents
//     is not an integer >= 0; else true.
// setQuantity(sku, qty)  sets the qty; qty 0 removes the item. Returns false and
//     changes nothing for an unknown SKU or a qty that is not an integer >= 0.
// removeItem(sku)  returns false for an unknown SKU.
// clear()  removes all items and the coupon.
// applyCoupon(code)  codes are case-insensitive. "SAVE10": 10% off the subtotal,
//     rounded down to whole cents. "FLAT5": 500 cents off, but the total never goes
//     below 0. A known code replaces the active coupon and returns true. An unknown
//     code returns false and keeps the active coupon.
import QtQuick

QtObject {
    id: root
    property ListModel items: ListModel {}
    property string coupon: ""
    property int _rev: 0

    readonly property int count: { _rev; var n = 0; for (var i = 0; i < items.count; ++i) n += items.get(i).qty; return n }
    readonly property int subtotalCents: { _rev; var s = 0; for (var i = 0; i < items.count; ++i) s += items.get(i).priceCents * items.get(i).qty; return s }
    readonly property int discountCents: coupon === "SAVE10" ? Math.floor(subtotalCents / 10)
                                       : coupon === "FLAT5" ? Math.min(500, subtotalCents) : 0
    readonly property int totalCents: subtotalCents - discountCents

    function _isCount(v, min) { return typeof v === "number" && Number.isInteger(v) && v >= min }
    function _find(sku) { for (var i = 0; i < items.count; ++i) if (items.get(i).sku === sku) return i; return -1 }

    function addItem(sku, name, priceCents, qty) {
        if (qty === undefined) qty = 1
        if (!_isCount(qty, 1) || !_isCount(priceCents, 0)) return false
        var i = _find(sku)
        if (i >= 0) items.setProperty(i, "qty", items.get(i).qty + qty)
        else items.append({ sku: sku, name: name, priceCents: priceCents, qty: qty })
        _rev++
        return true
    }
    function setQuantity(sku, qty) {
        var i = _find(sku)
        if (i < 0 || !_isCount(qty, 0)) return false
        if (qty === 0) items.remove(i)
        else items.setProperty(i, "qty", qty)
        _rev++
        return true
    }
    function removeItem(sku) {
        var i = _find(sku)
        if (i < 0) return false
        items.remove(i)
        _rev++
        return true
    }
    function clear() { items.clear(); coupon = ""; _rev++ }
    function applyCoupon(code) {
        var c = String(code).toUpperCase()
        if (c !== "SAVE10" && c !== "FLAT5") return false
        coupon = c
        return true
    }
}
