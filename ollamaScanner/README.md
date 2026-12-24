# ollamaScanner

A Python script that finds Ollama servers in a network. It checks each host of a subnet for an open port and then asks the Ollama API to confirm the server.

Scan only networks that you have permission to scan.

## Usage

Requirements: Python 3 and `requests`. The `--arp` option also needs `arp-scan`.

```bash
pip install -r requirements.txt
python3 ollama_scanner.py 192.168.1.0/24
```

With ARP discovery, only live hosts are checked. `arp-scan` usually needs root, and the script does not call `sudo` itself:

```bash
sudo python3 ollama_scanner.py 192.168.1.0/24 --arp --interface eth0
```

| Argument | Default | Meaning |
|---|---|---|
| `subnet` | required | Subnet in CIDR notation |
| `--ports` | `11434` | One or more ports |
| `--workers` | `64` | Number of parallel threads |
| `-v`, `--verbose` | off | Print each host and port |
| `--arp` | off | Find hosts with `arp-scan` |
| `--interface` | none | Network interface for `arp-scan` |

For each open port, the script calls `/api/version`. If that fails, it calls `/api/tags`. A summary at the end lists each server with its version.

## Known limits

- If `arp-scan` is missing or fails, the script stops with "No hosts found". The message "falling back to full scan" is wrong. Run it again without `--arp`.
- The timeouts are fixed in the code: 0.3 s for the port check and 1.5 s for each API request. A slow host can be missed.
- It uses plain HTTP only.
