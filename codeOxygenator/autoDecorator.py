import os
import time
import requests

class AutoDecorator:
    def __init__(self):
        self.api_key = os.environ.get("OPENAI_API_KEY")
        if not self.api_key:
            raise ValueError("OpenAI API key not found in environment variables.")

    def analyze_and_decorate_file(self, path):
        """Decorate the file in place. Return False if the file was not rewritten."""
        if not os.path.isfile(path):
            print(f"Error: The file '{path}' does not exist.")
            return False

        with open(path, 'r', encoding='utf-8') as file:
            content = file.read()

        char_count = len(content)
        token_count = round(char_count / 4)  # Rough estimation
        print(f"{os.path.basename(path)} - Char count: {char_count} - Token count: {token_count}")

        start_time = time.time()
        decorated_content = self.send_to_gpt4(content)
        elapsed_time = time.time() - start_time
        print(f"API request took {elapsed_time:.2f} seconds.")

        if not decorated_content:
            print(f"{path} was not changed.")
            return False

        with open(path, 'w', encoding='utf-8') as file:
            file.write(decorated_content)
        return True

    def send_to_gpt4(self, content):
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}"
        }

        prompt = (
            "Add Doxygen comments to a given codebase, focusing on classes, methods, and public interfaces. Provide a brief description, parameters, and return values using Doxygen syntax. The output should only include the original code augmented with these comments, ensuring all original lines, includes, imports, and defines remain unchanged. Avoid enclosing comment boxes or markdown-comment blocks and do not address issues other than documentation.")

        payload = {
            "model": "gpt-4-0125-preview", # latest 20240402
            #"prompt": f"{prompt}\n\n{content}",
            #"response_format": {"type": "json_object"},
               "messages": [
                  {
                    "role": "system",
                    "content": f"{prompt}",
                },
                {
                    "role": "user",
                    "content": f"{content}",
                }
            ],
            "max_tokens": 4096,
            #"temperature": 0.5,
            #"top_p": 1.0,
            #"frequency_penalty": 0.0,
            #"presence_penalty": 0.0
        }
        try:
            response = requests.post(
                "https://api.openai.com/v1/chat/completions",
                headers=headers,
                json=payload,
                timeout=600
            )
            response.raise_for_status()  # This will raise an exception for HTTP error responses
            choice = response.json()['choices'][0]
            if choice.get('finish_reason') != 'stop':
                # e.g. "length": the reply is cut off and would truncate the file
                print(f"Incomplete reply from OpenAI (finish_reason: {choice.get('finish_reason')}).")
                return None
            return choice['message']['content']
        except requests.exceptions.RequestException as e:
            print(f"Failed to send request to OpenAI: {e}")
            return None
