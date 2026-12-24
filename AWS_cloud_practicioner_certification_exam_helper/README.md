# Quiz Application for AWS Certification Preparation

A small Flask web quiz to practice for the AWS Cloud Practitioner certification. It asks random questions and explains the answer after each one. The answers were generated using GPT4.

<img src="aws_trainer.png" alt="Quiz in a browser: score, a question about cost optimization, four answer buttons and the explanation" width="500">

## Usage

You need Python 3. Run these commands in this directory, because the app reads `questions.md` from the current directory.

```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
python -m pip install -r requirements.txt
flask run
```

Open `http://127.0.0.1:5000`. Click an answer, or press A, S, D or F for the first to fourth answer. The next question appears after 3 seconds.

## Questions

[questions.md](questions.md) holds 40 questions (Sets 4 to 7). The app reads it at start. To add a question, keep this block form and put a blank line between blocks:

```text
1. **Topic:**
   Question text on one line?
   - A. first
   - B. second
   - C. third
   - D. fourth
   > **Answer: C**
   > **Explanation:** text on one line
```

## Known limits

- The page does not mark the correct answer button. It only says "correct" or "incorrect" and shows the explanation.
- A second click or key press during the 3 second pause counts again in the score.
- The score is lost when you reload the page.
- Questions are random and can repeat.

## Author

- Marcel Petrick
- Email: [mail@marcelpetrick.it](mailto:mail@marcelpetrick.it)

## License

This project is licensed under the GNU General Public License v3.0 - see the [LICENSE](LICENSE) file for details.
