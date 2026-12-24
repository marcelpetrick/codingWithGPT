// Main game entry point
import CoreGame from './game/CoreGame.js';

let game = null;
let pausedByTab = false;

// Wait for DOM to be fully loaded before initializing the game
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    console.error('Canvas element not found');
    return;
  }

  // Initialize the core game
  game = new CoreGame(canvas);

  // Start the game immediately
  game.startGame();
});

// Error handling for the game
window.addEventListener('error', (event) => {
  console.error('Game error:', event.error);
  // Optionally display error message to user
});

// Handle game visibility changes (browser tab switching)
window.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // Game is paused when tab is hidden
    if (game && game.getGameState() === 'playing') {
      game.pauseGame();
      pausedByTab = true;
    }
  } else {
    // Resume only if the hidden tab caused the pause, not the player
    if (pausedByTab && game.getGameState() === 'paused') {
      game.resumeGame();
    }
    pausedByTab = false;
  }
});

export { CoreGame };
