# needed a replacement for the suggested, but not working options: why not do a stupid request and parese the resulting page?
# Taken fron https://codefather.tech/blog/youtube-search-python/ and expanded.
def directSearch(input):
    import urllib.parse
    import urllib.request
    import re

    search_keyword = urllib.parse.quote_plus(input)
    html = urllib.request.urlopen("https://www.youtube.com/results?search_query=" + search_keyword, timeout=30)
    video_ids = re.findall(r"watch\?v=(\S{11})", html.read().decode())
    if not video_ids:
        raise SystemExit("no result for: " + input)
    result = "https://www.youtube.com/watch?v=" + video_ids[0]
    print("result:", result)

if __name__ == "__main__":
    directSearch("bach jauchzet frohlocket")
# result: https://www.youtube.com/watch?v=DlwcZT1XVss - which works
