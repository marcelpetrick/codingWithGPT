import requests
import time

def download_file(url):
    """
    Downloads a file from the specified URL and measures the download time and speed.
    Prints the results in a single line with the time of day (HH:MM:SS).

    Args:
        url (str): The URL of the file to be downloaded.
    """
    try:
        start_time = time.perf_counter()
        # The timeout limits each wait for the server, not the whole download
        response = requests.get(url, timeout=30)
        end_time = time.perf_counter()

        if response.status_code == 200:
            file_size = len(response.content) / (1024 * 1024)  # File size in MB
            download_time = end_time - start_time  # Time in seconds
            download_speed = (file_size * 8) / download_time  # Speed in Mbps

            # Time of day: HH:MM:SS
            current_time = time.strftime("%H:%M:%S")

            print(f"{current_time} | File Size: {file_size:.2f} MB | Time: {download_time:.2f} s | Speed: {download_speed:.2f} Mbps")
        else:
            print(f"{time.strftime('%H:%M:%S')} | Failed to download file. Status: {response.status_code}")
    except requests.RequestException as e:
        print(f"{time.strftime('%H:%M:%S')} | Error: {e}")

def main():
    """
    Main function for downloading a file at regular intervals and logging the download speed.
    """
    #url = "https://random-data-api.com/api/v2/users?size=100" # URL of the file to be downloaded - sadly only 0.08 MB
    url = "https://archive.org/download/4-mlinux-32.0-core/grub2-boot.iso" # 7.7 MB

    try:
        while True:
            download_file(url)
            time.sleep(10)  # Wait 10 seconds before next download
    except KeyboardInterrupt:
        pass  # Ctrl+C is the normal way to stop

if __name__ == "__main__":
    main()
