# HTTP sender and receiver test

A test project for the local network: a sender uploads an image over HTTP, and a receiver does the heavy work and returns only TRUE or FALSE. This lets a small client hand image checks, such as "is there a cat?", to another machine. Sockets were an option too, but HTTP is more useful here.

<img src="cat.gif" width="400" alt="Camera picture of a white cat with orange patches, standing on its hind legs at a planter on a balcony, with a time stamp at the top">

| Script | Role |
|---|---|
| `receiver.py` | Flask server, endpoint `/upload`, port 5000. A stub that always returns TRUE. |
| `receiver_catProcessor.py` | The same server with YOLOv5. Returns TRUE if it detects a cat. |
| `sender.py` | Uploads the sample GIFs and prints the time for each request. |
| `sender_catProcessor.py` | Uploads numbered frames from a folder and stops at the first cat. |
| `call-detect_cats.sh` | Example caller that reads the exit code of `sender_catProcessor.py`. |

## Python environment

Use Python 3.11 with the pinned requirements. Pillow 13 requires Python 3.11 or later. NumPy 2.4.6 supports Python 3.11.

```sh
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

The optional cat detector also needs YOLOv5 and its model environment. Those dependencies are not included in `requirements.txt`.

## Run

1. Set `url` in `send_file()` in the sender script to your receiver. For one machine, use the commented `127.0.0.1` line.
2. Start a receiver in this directory:

   ```sh
   .venv/bin/python receiver.py               # stub
   .venv/bin/python receiver_catProcessor.py  # cat detector, loads yolov5s.pt
   ```

3. Start a sender in a second terminal, in the same directory:

   ```sh
   .venv/bin/python sender.py
   .venv/bin/python sender_catProcessor.py tempgifs 10
   ```

The arguments of `sender_catProcessor.py` are the image folder and a frame limit. It sends `.jpg` and `.gif` files whose frame number is below the limit. The exit code is `0` if it finds a cat, else `1`.

`call-detect_cats.sh` runs the same script with the limit `1` through `python3`. Activate the virtual environment before you use it.

## Known limits

- The receiver address is hard-coded in both sender scripts.
- In `receiver.py`, the brightness check is commented out. The FALSE and TRUE comments in `sender.py` do not match this.
- The receivers listen on all network interfaces and have no authentication. Use them only in a trusted network.
- The receivers keep all uploads in `temp/`. A file with the same name is overwritten.
