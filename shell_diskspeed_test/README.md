# Speed test for disks (SD cards)

Measures the sequential write and read speed of a disk with a test file of any size. The results are colored and easy to read.

## Usage

You need Bash and `dd`. The `fio` method also needs `fio`. By default, the test file goes into the current directory. To test a disk, change to a directory on that disk and call the script by its path:

```bash
bash speedtest.sh [dd|fio] [filename]
```

| Setting | Default | Meaning |
| --- | --- | --- |
| first argument | `dd` | Method: `dd` or `fio` |
| second argument | `io_testfile.bin` | Test file |
| `SIZE_GB` (environment) | `1` | Test size in GB |

For example, `SIZE_GB=2 bash speedtest.sh fio`.

<img src="shell_diskspeed_test.png" alt="Terminal output of a 1 GB dd run on a removable disk: write 62.8 MB/s, read 90.3 MB/s" width="530">

## Known limits

- **The script overwrites the test file.** Do not give the name of a file that you need.
- The test file and the logs (`dd_write.log`, `dd_read.log`, `fio_write.log`, `fio_read.log`) stay in the current directory. Delete them after the test.
- The final summary reads only the `dd` logs. After an `fio` run it is empty, or it shows values from an earlier `dd` run.
- On FAT32 partitions, obey the 4 GB file size limit.
- The header comment in the script gives an old file name and a default of 10 GB. The real default is 1 GB.

## License

GPLv3 - mail@marcelpetrick.it
