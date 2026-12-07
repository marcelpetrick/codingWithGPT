// CartView: shows a CartModel. Set the property cart.
// Children, found by objectName:
//   "totalLabel"  Text: "Total: " followed by Money.formatCents(cart.totalCents)
//   "countLabel"  Text: "1 item" for a count of 1, else "<count> items" (also "0 items")
//   "checkout"    Button: enabled only if the cart holds at least one piece
//   "list"        ListView with one delegate per cart item
import QtQuick
import QtQuick.Controls
import Cart

Column {
    id: view
    property CartModel cart
    width: 300

    ListView {
        objectName: "list"
        width: parent.width; height: 200
        model: view.cart ? view.cart.items : null
        delegate: Text { text: name + " x" + qty }
    }
    Text {
        objectName: "countLabel"
        text: !view.cart ? "" : view.cart.count === 1 ? "1 item" : view.cart.count + " items"
    }
    Text {
        objectName: "totalLabel"
        text: view.cart ? "Total: " + Money.formatCents(view.cart.totalCents) : ""
    }
    Button {
        objectName: "checkout"
        text: "Checkout"
        enabled: !!view.cart && view.cart.count > 0
    }
}
