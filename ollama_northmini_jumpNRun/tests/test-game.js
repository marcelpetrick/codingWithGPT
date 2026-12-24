// Basic game functionality tests
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Game from '../src/game/Game.js';
import CoreGame from '../src/game/CoreGame.js';
import InputManager from '../src/input/InputManager.js';
import Player from '../src/entities/Player.js';
import PhysicsEngine from '../src/physics/PhysicsEngine.js';
import LevelManager from '../src/levels/LevelManager.js';
import UIManager from '../src/ui/UIManager.js';

describe('Game Core Functionality', () => {
  let game;
  let inputManager;

  beforeEach(() => {
    // Create mock canvas
    const mockCanvas = {
      width: 800,
      height: 400,
      getContext: () => ({
        fillStyle: '',
        fillRect: () => {},
        drawImage: () => {},
        fillText: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
        scale: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        stroke: () => {},
      }),
    };

    game = new Game(mockCanvas);
    inputManager = new InputManager();
  });

  afterEach(() => {
    if (game) {
      game.destroy();
    }
  });

  it('should initialize game with correct properties', () => {
    expect(game.isRunning).toBe(false);
    expect(game.isPaused).toBe(false);
    expect(game.getScore()).toBe(0);
    expect(game.getLives()).toBe(3);
    expect(game.currentLevel).toBe(1);
  });

  it('should start and stop game loop', () => {
    game.start();
    expect(game.isRunning).toBe(true);

    game.pause();
    expect(game.isPaused).toBe(true);
  });

  it('should handle input manager updates', () => {
    inputManager.update(16.67);
    expect(inputManager.isKeyPressed('ArrowRight')).toBe(false);

    // Simulate key press
    inputManager.keys['ArrowRight'] = true;
    expect(inputManager.isKeyPressed('ArrowRight')).toBe(true);
  });

  it('should create player with correct initial state', () => {
    const player = new Player(game);
    expect(player.x).toBe(100);
    expect(player.y).toBe(200);
    expect(player.width).toBe(32);
    expect(player.height).toBe(48);
    expect(player.state).toBe('idle');
    expect(player.facing).toBe('right');
  });
});

describe('Physics Engine Tests', () => {
  it('should update physics with gravity', () => {
    const physics = new PhysicsEngine();

    // Create a dynamic object
    const obj = {
      x: 100,
      y: 100,
      width: 32,
      height: 32,
      body: {
        type: 'dynamic',
        velocity: { x: 0, y: 0 },
        enabled: true,
      },
    };

    physics.addObject(obj);
    physics.update(1000); // 1 second

    // Object should have gained downward velocity from gravity
    expect(obj.body.velocity.y).toBeGreaterThan(0);
  });

  it('should detect collisions between objects', () => {
    const physics = new PhysicsEngine();

    const objA = {
      x: 100,
      y: 100,
      width: 32,
      height: 32,
      body: { type: 'dynamic', enabled: true, velocity: { x: 0, y: 0 } },
    };

    const objB = {
      x: 120, // Overlapping with objA
      y: 100,
      width: 32,
      height: 32,
      body: { type: 'dynamic', enabled: true, velocity: { x: 0, y: 0 } },
    };

    physics.addObject(objA);
    physics.addObject(objB);

    physics.update(16.67);

    // Objects should be colliding
    expect(physics.checkCollision(objA, objB)).toBe(true);
  });
});

describe('Level Manager Tests', () => {
  it('should load first level with correct objects', () => {
    const game = {
      setLevel: () => {},
      player: { x: 100, y: 200, width: 32, height: 48, velocity: { x: 0, y: 0 } },
      setScore: () => {},
      getScore: () => 0,
      setLives: () => {},
      getLives: () => 3,
    };

    const levelManager = new LevelManager(game);
    levelManager.loadLevel(0);

    expect(levelManager.currentLevel).toBeDefined();
    expect(levelManager.platforms).toBeDefined();
    expect(levelManager.coins).toBeDefined();
    expect(levelManager.enemies).toBeDefined();
  });
});

describe('UI System Tests', () => {
  it('should initialize UI manager', () => {
    const ui = new UIManager();
    expect(ui.pauseVisible).toBe(false);
    expect(ui.gameOverVisible).toBe(false);
    expect(ui.startVisible).toBe(false);
    expect(ui.getScore()).toBe(0);
    expect(ui.getLives()).toBe(3);
  });

  it('should update score and lives', () => {
    const ui = new UIManager();
    ui.updateScore(500);
    ui.updateLives(1);

    expect(ui.getScore()).toBe(500);
    expect(ui.getLives()).toBe(1);
  });
});


describe('CoreGame, the class that the page uses', () => {
  let game;
  const step = 1000 / 60;
  const press = (code) => document.dispatchEvent(new KeyboardEvent('keydown', { code }));
  const release = (code) => document.dispatchEvent(new KeyboardEvent('keyup', { code }));
  const run = (steps) => {
    let top = game.player.y;
    for (let i = 0; i < steps; i++) {
      game.update(step);
      top = Math.min(top, game.player.y);
    }
    return top;
  };

  beforeEach(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 400;
    const ctx = { texts: [] };
    for (const name of ['fillRect', 'save', 'restore', 'translate', 'rotate', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fill']) {
      ctx[name] = () => {};
    }
    ctx.fillText = (text) => ctx.texts.push(text);
    canvas.getContext = () => ctx;
    game = new CoreGame(canvas);
    game.startGame();
  });

  afterEach(() => {
    game.destroy();
  });

  it('should land the player on the ground', () => {
    run(120);
    expect(game.player.y + game.player.height).toBe(350);
    expect(game.player.isGrounded()).toBe(true);
  });

  it('should bring the player back after a jump with a held key', () => {
    run(120);
    press('Space');
    const top = run(120);
    release('Space');
    expect(top).toBeLessThan(260);
    expect(top).toBeGreaterThan(230);
    expect(game.player.y).toBe(302);
    expect(game.player.jumpCount).toBe(0);
  });

  it('should allow a double jump with a second key press', () => {
    run(120);
    press('Space');
    run(15);
    release('Space');
    run(1);
    press('Space');
    expect(run(120)).toBeLessThan(230);
    release('Space');
    expect(game.player.y).toBe(302);
  });

  it('should keep the player inside the level', () => {
    press('ArrowLeft');
    run(300);
    release('ArrowLeft');
    expect(game.player.x).toBe(0);
    press('ArrowRight');
    run(600);
    release('ArrowRight');
    expect(game.player.x).toBe(768);
  });

  it('should pause, draw the pause screen and resume on Escape', () => {
    press('Escape');
    expect(game.getGameState()).toBe('paused');
    expect(game.ctx.texts).toContain('PAUSED');
    press('Escape');
    expect(game.getGameState()).toBe('playing');
  });

  it('should restart from the restart button after game over', () => {
    game.setLives(0);
    game.update(step);
    expect(game.getGameState()).toBe('gameover');
    game.uiManager.handleClick(400, 240);
    expect(game.getGameState()).toBe('playing');
    expect(game.isRunning).toBe(true);
    expect(game.getLives()).toBe(3);
  });

  it('should load each level before the game is complete', () => {
    game.levelManager.levels.push(game.levelManager.levels[0]);
    game.nextLevel();
    expect(game.getGameState()).toBe('playing');
    game.nextLevel();
    expect(game.getGameState()).toBe('gameover');
  });
});
