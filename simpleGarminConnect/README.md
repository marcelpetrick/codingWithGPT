# simpleGarminConnect

A simple test of the unofficial Garmin Connect API, to get more data out of a Garmin Connect account. It prints your user profile and all runs of the current year as JSON.

## Usage

You need Python 3.12 or later and a Garmin Connect account.

1. Install the package: `pip install -r requirements.txt`
2. Put your login data into `credentials.json` in this directory. Git tracks this file, although `.gitignore` lists it. Do not commit your password.

   ```json
   {
     "email": "you@example.com",
     "password": "your-password"
   }
   ```

3. Run the script in this directory: `python3 simpleGarminConnect.py`

## Results

- First use case: acquire general data (the user profile). It works.
- Second use case: acquire all runs of the current year. It works: 20 runs, then filtered with `grep` for the average heart rate. Wow, amazing.

```bash
$ python3 simpleGarminConnect.py | grep "averageHR"
        "averageHR": 126.0,
        "averageHR": 139.0,
        "averageHR": 145.0,
        "averageHR": 134.0,
        "averageHR": 118.0,
        "averageHR": 140.0,
        "averageHR": 151.0,
        "averageHR": 146.0,
        "averageHR": 139.0,
        "averageHR": 132.0,
        "averageHR": 149.0,
        "averageHR": 131.0,
        "averageHR": 144.0,
        "averageHR": 123.0,
        "averageHR": 137.0,
        "averageHR": 137.0,
        "averageHR": 117.0,
        "averageHR": 147.0,
        "averageHR": 120.0,
        "averageHR": 133.0,
```

## Known limits

- The password is stored as plain text.
- The output contains personal data (profile and activities). Be careful where you send it.
- The year is always the current one.
- Only activities whose type key is exactly `running` count.
