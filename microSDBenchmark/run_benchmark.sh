#!/usr/bin/env bash
# Benchmark script for microSD cards.
# Requires root. Run with: sudo bash run_benchmark.sh [runs] [size_mb]
# Defaults: 3 runs, 512 MB each
# Environment: DEVICE, PARTITION and MNT select the card and the mount point.
# Dependencies: hdparm, dd, fio, ioping

set -e

DEVICE=${DEVICE:-/dev/mmcblk0}
PARTITION=${PARTITION:-/dev/mmcblk0p1}
MNT=${MNT:-/tmp/sdcard_bench}
TESTFILE=$MNT/bench_test.bin
RUNS=${1:-3}
TEST_SIZE_MB=${2:-512}

usage() {
    echo "Usage: sudo [DEVICE=...] [PARTITION=...] [MNT=...] bash run_benchmark.sh [runs] [size_mb]"
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
    usage
    exit 0
fi
if (( $# > 2 )) || [[ ! $RUNS =~ ^[1-9][0-9]*$ || ! $TEST_SIZE_MB =~ ^[1-9][0-9]*$ ]]; then
    usage >&2
    exit 2
fi
for dev in "$DEVICE" "$PARTITION"; do
    if [[ ! -b $dev ]]; then
        echo "Error: $dev is not a block device. Is the card inserted?" >&2
        exit 1
    fi
done
if (( EUID != 0 )); then
    echo "Error: run this script as root." >&2
    exit 1
fi
for tool in hdparm dd fio ioping; do
    if ! command -v "$tool" >/dev/null; then
        echo "Error: $tool is not installed." >&2
        exit 1
    fi
done

extract_speed() {
    grep -oP '\d+(\.\d+)? [MG]B/s' <<< "$1" | tail -1
}

to_mbs() {
    local val unit
    read -r val unit <<< "$1"
    if [[ "$unit" == "GB/s" ]]; then
        awk "BEGIN{printf \"%.1f\", $val * 1024}"
    else
        awk "BEGIN{printf \"%.1f\", $val}"
    fi
}

avg() {
    local arr=("$@")
    local sum=0 count=${#arr[@]}
    [[ $count -eq 0 ]] && echo "N/A" && return
    for v in "${arr[@]}"; do sum=$(awk "BEGIN{print $sum + $v}"); done
    awk "BEGIN{printf \"%.1f\", $sum / $count}"
}

echo "==> Mounting $PARTITION at $MNT"
mkdir -p "$MNT"
mount "$PARTITION" "$MNT"

# Remove the test files and unmount, also after an error or Ctrl+C.
cleanup() {
    local status=$?
    rm -f "$TESTFILE" "$MNT/fio_test.bin"
    echo ""
    echo "==> Unmounting"
    if ! umount "$MNT"; then
        echo "Error: could not unmount $MNT. Unmount it before you remove the card." >&2
        status=1
    fi
    exit "$status"
}
trap cleanup EXIT
# A failed tool prints its captured output before the script stops.
run() {
    local out
    if ! out=$("$@" 2>&1); then
        echo "$out" >&2
        echo "Error: $1 failed." >&2
        return 1
    fi
    echo "$out"
}

# --- hdparm raw read ---
echo ""
echo "==> hdparm: raw block device read"
HDPARM_OUT=$(run hdparm -t --direct "$DEVICE")
echo "$HDPARM_OUT"

# --- dd sequential runs ---
WRITE_SPEEDS=()
READ_SPEEDS=()

for i in $(seq 1 "$RUNS"); do
    echo ""
    echo "--- Sequential run $i / $RUNS ---"

    echo "  WRITE ${TEST_SIZE_MB} MB..."
    WRITE_OUT=$(run dd if=/dev/zero of="$TESTFILE" bs=1M count="$TEST_SIZE_MB" conv=fdatasync)
    WRITE_LINE=$(echo "$WRITE_OUT" | tail -1)
    echo "  $WRITE_LINE"
    spd=$(extract_speed "$WRITE_LINE")
    [[ -n "$spd" ]] && WRITE_SPEEDS+=("$(to_mbs "$spd")")

    echo "  Dropping page cache..."
    echo 3 > /proc/sys/vm/drop_caches

    echo "  READ ${TEST_SIZE_MB} MB..."
    READ_OUT=$(run dd if="$TESTFILE" of=/dev/null bs=1M)
    READ_LINE=$(echo "$READ_OUT" | tail -1)
    echo "  $READ_LINE"
    spd=$(extract_speed "$READ_LINE")
    [[ -n "$spd" ]] && READ_SPEEDS+=("$(to_mbs "$spd")")

    rm -f "$TESTFILE"
done

avg_write=$(avg "${WRITE_SPEEDS[@]}")
avg_read=$(avg "${READ_SPEEDS[@]}")

# --- fio 4K random I/O ---
echo ""
echo "==> fio: 4K random write (queue depth 1, 30s)"
FIO_RNDW_QD1=$(run fio --name=4k_rndwrite_qd1 \
    --filename="$MNT/fio_test.bin" \
    --rw=randwrite --bs=4k --direct=1 \
    --ioengine=libaio --iodepth=1 \
    --size=256m --runtime=30 --time_based \
    --output-format=normal)
echo "$FIO_RNDW_QD1" | grep -E "iops|bw="
rm -f "$MNT/fio_test.bin"

echo ""
echo "==> fio: 4K random write (queue depth 32, 30s)"
FIO_RNDW_QD32=$(run fio --name=4k_rndwrite_qd32 \
    --filename="$MNT/fio_test.bin" \
    --rw=randwrite --bs=4k --direct=1 \
    --ioengine=libaio --iodepth=32 \
    --size=256m --runtime=30 --time_based \
    --output-format=normal)
echo "$FIO_RNDW_QD32" | grep -E "iops|bw="
rm -f "$MNT/fio_test.bin"

echo ""
echo "==> fio: 4K random read (queue depth 1, 30s)"
# pre-create file for read test
run dd if=/dev/urandom of="$MNT/fio_test.bin" bs=1M count=256 conv=fdatasync >/dev/null
echo 3 > /proc/sys/vm/drop_caches
FIO_RNDR_QD1=$(run fio --name=4k_rndread_qd1 \
    --filename="$MNT/fio_test.bin" \
    --rw=randread --bs=4k --direct=1 \
    --ioengine=libaio --iodepth=1 \
    --size=256m --runtime=30 --time_based \
    --output-format=normal)
echo "$FIO_RNDR_QD1" | grep -E "iops|bw="

echo ""
echo "==> fio: 4K random read (queue depth 32, 30s)"
echo 3 > /proc/sys/vm/drop_caches
FIO_RNDR_QD32=$(run fio --name=4k_rndread_qd32 \
    --filename="$MNT/fio_test.bin" \
    --rw=randread --bs=4k --direct=1 \
    --ioengine=libaio --iodepth=32 \
    --size=256m --runtime=30 --time_based \
    --output-format=normal)
echo "$FIO_RNDR_QD32" | grep -E "iops|bw="
rm -f "$MNT/fio_test.bin"

# --- ioping latency ---
echo ""
echo "==> ioping: access latency (200 requests)"
IOPING_OUT=$(run ioping -c 200 "$MNT")
echo "$IOPING_OUT"

echo ""
echo "==> Done. Results were printed to stdout; no markdown file was updated."
echo "    Avg sequential write: ${avg_write} MB/s | Avg sequential read: ${avg_read} MB/s"
