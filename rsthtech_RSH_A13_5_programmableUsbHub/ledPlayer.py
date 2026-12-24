import subprocess
import sys
import time
from pathlib import Path
import numpy as np
import pygame

# Configuration
HUB_LOCATION = "2-1"  # Replace with your USB hub location
PORT_NUMBER = 1  # The port to control
NOTES_FILE = Path(__file__).with_name("odeToJoy.notes")  # File containing notes (e.g., C D E F G)
TEMPO = 120  # Beats per minute (default)

# Calculate note duration based on tempo
def calculate_note_duration(tempo):
    return 60 / tempo  # Duration of a quarter note in seconds

# Switch the port power (1 = on, 0 = off); raises if uhubctl fails
def set_usb_port(state):
    subprocess.run(["sudo", "uhubctl", "-l", HUB_LOCATION, "-p", str(PORT_NUMBER), "-a", str(state)], check=True)

# Turn the USB hub port on
def turn_on_usb_port():
    set_usb_port(1)

# Turn the USB hub port off
def turn_off_usb_port():
    set_usb_port(0)

# Load notes from a file
def load_notes(file_path):
    with open(file_path, "r") as file:
        notes = file.read().strip().split()
    return notes

# Play a note using pygame
def play_audio(note, duration):
    frequencies = {
        "C": 261.63,
        "D": 293.66,
        "E": 329.63,
        "F": 349.23,
        "G": 392.00,
        "A": 440.00,
        "B": 493.88,
    }

    if note not in frequencies:
        return  # Skip invalid notes

    frequency = frequencies[note]
    sample_rate = 44100  # Hz
    t = np.linspace(0, duration, int(sample_rate * duration), endpoint=False)  # Time array
    wave = (32767 * 0.5 * np.sin(2 * np.pi * frequency * t)).astype(np.int16)  # Sine wave

    # The wave is 1-D, so the mixer must really be mono
    pygame.mixer.init(frequency=sample_rate, size=-16, channels=1, allowedchanges=0)
    sound = pygame.sndarray.make_sound(wave)
    sound.play()
    time.sleep(duration)
    sound.stop()

# Main function to play notes and control USB LED
def main():
    note_duration = calculate_note_duration(TEMPO)
    notes = load_notes(NOTES_FILE)

    for note in notes:
        print(f"Playing note: {note}")

        # Turn on USB port
        turn_on_usb_port()

        try:
            # Play audio for the note
            play_audio(note, note_duration)
        finally:
            # Turn off USB port, also on an error or Ctrl+C
            turn_off_usb_port()
        time.sleep(note_duration / 2)  # Add a short gap between notes

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except (OSError, subprocess.CalledProcessError, pygame.error) as e:
        sys.exit(f"Error: {e}")
