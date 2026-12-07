.pragma library
// formatCents(cents): formats an amount of cents as a string with two decimals
// and "," between groups of three integer digits:
//   123456 -> "1,234.56", 1234 -> "12.34", 5 -> "0.05", 0 -> "0.00", -5 -> "-0.05".
// Input that is not an integer is first rounded to the nearest cent (Math.round).
function formatCents(cents) {
    var c = Math.round(cents);
    var sign = c < 0 ? "-" : "";
    c = Math.abs(c);
    var whole = Math.floor(c / 100).toString();
    var frac = (c % 100).toString().padStart(2, "0");
    return sign + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + frac;
}
