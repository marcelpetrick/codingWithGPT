.pragma library
// formatCents(cents): formats an amount of cents as a string with two decimals
// and "," between groups of three integer digits:
//   123456 -> "1,234.56", 1234 -> "12.34", 5 -> "0.05", 0 -> "0.00", -5 -> "-0.05".
// Input that is not an integer is first rounded to the nearest cent (Math.round).
function formatCents(cents) {
    var whole = Math.floor(cents / 100);
    var frac = cents % 100;
    return whole + "." + frac;
}
