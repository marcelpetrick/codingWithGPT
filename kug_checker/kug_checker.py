import sys
import pandas as pd

SUM_ROW = 42  # data index of the sum row: Excel row 56
EXPECTED_SUM = 136

class KUGChecker:
    def __init__(self, file_path):
        self.file_path = file_path
        self.data = None

    def load_data(self):
        self.data = pd.read_excel(self.file_path, sheet_name='KUG_April', skiprows=12)

    def check_employee_name(self):
        employee_name_row_index = self.data[self.data.iloc[:, 0].astype(str).str.contains('Name des Mitarbeiters:', na=False)].index
        if len(employee_name_row_index) > 0:
            employee_name = self.data.iloc[employee_name_row_index[0], 3]
            return pd.isnull(employee_name)
        return True

    def check_vacation_days(self):
        return self.data['Unnamed: 7'].isnull().values.any()

    def check_bottom_date(self):
        bottom_date = self.data.iloc[-1, 1]
        return pd.isnull(bottom_date)

    def check_hours_exceed_10(self):
        hours_logged = self.data['Unnamed: 4'].apply(pd.to_numeric, errors='coerce')
        # the sum row is not a day
        return (hours_logged.drop(SUM_ROW, errors='ignore') > 10).any()

    def check_sum_of_hours(self):
        if SUM_ROW in self.data.index:
            total = pd.to_numeric(self.data.at[SUM_ROW, 'Unnamed: 4'], errors='coerce')
            return abs(total - EXPECTED_SUM) < 1e-6  # tolerate float rounding
        return False

    def run_checks(self):
        self.load_data()

        errors = []
        if self.check_employee_name():
            errors.append("Employee name is missing.")
        if self.check_vacation_days():
            errors.append("Vacation days not marked with an 'X' in column H.")
        if self.check_bottom_date():
            errors.append("Date at the bottom of the sheet is missing.")
        if self.check_hours_exceed_10():
            errors.append("There are cells with more than 10 hours logged.")
        if not self.check_sum_of_hours():
            errors.append("The sum of hours in cell E56 is missing or incorrect (should be 136 hours).")

        if errors:
            for error in errors:
                print("Error:", error)
        else:
            print("All checks passed. The sheet is correct.")
        return not errors


def main(argv):
    """Exit codes: 0 = all checks passed, 1 = checks failed, 2 = usage or file error."""
    usage = "Usage: python kug_checker.py input.xlsx"
    if argv in (["-h"], ["--help"]):
        print(usage)
        return 0
    if len(argv) != 1:
        print(usage, file=sys.stderr)
        return 2
    try:
        return 0 if KUGChecker(argv[0]).run_checks() else 1
    except Exception as error:  # missing file, not a workbook, or a different layout
        print(f"Cannot check {argv[0]}: {type(error).__name__}: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
