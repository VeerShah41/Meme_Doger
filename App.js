import { StatusBar } from "expo-status-bar";
import { useState, useEffect, useRef } from "react";
import { View, StyleSheet, Dimensions, Text, TouchableOpacity, Animated, Image } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Accelerometer } from 'expo-sensors';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");
const PLAYER_WIDTH = 70;
const PLAYER_HEIGHT = 10;

const BULLET_WIDTH = 20;
const BULLET_HEIGHT = 20;

const OBSTACLE_WIDTH = 50;
const OBSTACLE_HEIGHT = 50;

const GAME_STATES = {
  START: 'start',
  PLAYING: 'playing',
  GAME_OVER: 'gameOver'
};

const GAME_OVER_MESSAGES = [
  "💀 Skill Issue 💀",
  "😭 RIP Bozo 😭",
  "🤡 Get Rekt 🤡",
  "💸 You Died 💸",
  "🔥 L + Ratio 🔥",
  "💀 No Cap, You're Dead 💀",
  "😎 Not Very Poggers 😎",
  "🚫 Sus Moment 🚫",
  "👀 Piche Dheko! 👀",
  "🕵️ CID Case Closed! 🕵️"
];

// Meme obstacle types with audio files
// Add your images to assets/memes/ folder and uncomment image: require() lines
const OBSTACLE_TYPES = [
  { 
    emoji: "🔥", // Fire meme
    image: null, // require("./assets/memes/fire.jpg")
    color: "#FF0000", // Red
    audioFile: require("./assets/sounds/Aag.mp3"),
    name: "Aag"
  },
  { 
    emoji: "💥", // Boom/Explosion
    image: null, // require("./assets/memes/boom.jpg")
    color: "#FF0000", // Red
    audioFile: require("./assets/sounds/Boom.mp3"),
    name: "Boom"
  },
  { 
    emoji: "👶", // Choti Bachi
    image: null, // require("./assets/memes/choti_bachi.jpg")
    color: "#FF00FF", // Magenta
    audioFile: require("./assets/sounds/Choti Bachi ho kya.mp3"),
    name: "Choti Bachi"
  },
  { 
    emoji: "🤔", // Huh
    image: null, // require("./assets/memes/huh.jpg")
    color: "#0000FF", // Blue
    audioFile: require("./assets/sounds/Huh_ .mp3"),
    name: "Huh"
  },
  { 
    emoji: "💀", // Khatam (Game Over)
    image: null, // require("./assets/memes/khatam.jpg")
    color: "#800000", // Dark Red
    audioFile: require("./assets/sounds/KHATAM.mp3"),
    name: "Khatam"
  },
  { 
    emoji: "📚", // Padhai
    image: null, // require("./assets/memes/padhai.jpg")
    color: "#FFFF00", // Yellow
    audioFile: require("./assets/sounds/Kyu Nhi Horhi Padhai.mp3"),
    name: "Padhai"
  },
  { 
    emoji: "😎", // Maza Aya
    image: null, // require("./assets/memes/maza_aya.jpg")
    color: "#00FFFF", // Cyan
    audioFile: require("./assets/sounds/Maza Aya.mp3"),
    name: "Maza Aya"
  },
  { 
    emoji: "🎵", // Meme Song
    image: null, // require("./assets/memes/meme_song.jpg")
    color: "#FF00FF", // Magenta
    audioFile: require("./assets/sounds/Meme song.mp3"),
    name: "Meme Song"
  },
  { 
    emoji: "🤡", // Shitpost
    image: null, // require("./assets/memes/shitpost.jpg")
    color: "#800080", // Purple
    audioFile: require("./assets/sounds/Shitpost.mp3"),
    name: "Shitpost"
  },
];

const MIN_OBSTACLE_SPACING = OBSTACLE_WIDTH + 20; // Minimum distance between obstacles

export default function App() {
  const insets = useSafeAreaInsets();
  const [gameState, setGameState] = useState(GAME_STATES.START);
  const [playerX, setPlayerX] = useState((screenWidth - PLAYER_WIDTH) / 2);
  const [subscription, setSubscription] = useState(null);
  const [bullets, setBullets] = useState([]);
  const [obstacles, setObstacles] = useState([]);
  const [score, setScore] = useState(0);
  const [gameOverMessage, setGameOverMessage] = useState("");
  const soundRef = useRef({});
  
  // Calculate actual game area dimensions accounting for safe areas
  const gameAreaWidth = screenWidth;
  const gameAreaHeight = screenHeight - insets.top - insets.bottom;
  const playerBottomOffset = insets.bottom + 10;

  // Initialize sounds
  useEffect(() => {
    const loadSounds = async () => {
      try {
        // Create simple sound effects using Audio API
        // Note: In a real app, you'd load actual sound files
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
        });
      } catch (error) {
        console.log('Audio setup error:', error);
      }
    };
    loadSounds();
  }, []);

  // Play sound effect with haptic feedback
  const playSound = async (type, obstacleAudioFile = null) => {
    try {
      // Play audio file if provided (for obstacle-specific sounds)
      if (obstacleAudioFile) {
        try {
          const { sound } = await Audio.Sound.createAsync(obstacleAudioFile, {
            shouldPlay: true,
            volume: 0.5,
          });
          // Sound will play and auto-unload when finished
          sound.setOnPlaybackStatusUpdate((status) => {
            if (status.didJustFinish) {
              sound.unloadAsync();
            }
          });
        } catch (audioError) {
          // Audio file not found or error - silently continue with haptics only
          // console.log('Audio playback error:', audioError);
        }
      }

      // Haptic feedback
      if (type === 'shoot') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else if (type === 'hit') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } else if (type === 'gameOver') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch (error) {
      console.log('Sound/Haptic error:', error);
    }
  };

  const startGame = () => {
    setGameState(GAME_STATES.PLAYING);
    setScore(0);
    setBullets([]);
    setObstacles([]);
    setPlayerX((gameAreaWidth - PLAYER_WIDTH) / 2);
    setGameOverMessage("");
  };

  const handleBullet = () => {
    if (gameState !== GAME_STATES.PLAYING) return;
    
    playSound('shoot');
    const newBullet = {
      x: playerX + PLAYER_WIDTH / 2 - BULLET_WIDTH / 2,
      y: gameAreaHeight - PLAYER_HEIGHT - BULLET_HEIGHT - playerBottomOffset,
      id: Date.now().toString(),
    };
    setBullets((prevBullets) => [...prevBullets, newBullet]);
  };

  const checkCollisions = () => {
    // Check bullet-obstacle collisions
    setBullets((prevBullets) => {
      return prevBullets.filter((bullet) => {
        const hitObstacle = obstacles.some((obstacle) => {
          const collision = 
            bullet.x < obstacle.x + OBSTACLE_WIDTH &&
            bullet.x + BULLET_WIDTH > obstacle.x &&
            bullet.y < obstacle.y + OBSTACLE_HEIGHT &&
            bullet.y + BULLET_HEIGHT > obstacle.y;
          
          if (collision) {
            // Play obstacle-specific audio when hit
            playSound('hit', obstacle.audioFile);
            setScore((prev) => prev + 10);
            setObstacles((prev) => prev.filter((o) => o.id !== obstacle.id));
          }
          return collision;
        });
        return !hitObstacle;
      });
    });

    // Check player-obstacle collisions
    const playerY = gameAreaHeight - PLAYER_HEIGHT - playerBottomOffset;
    obstacles.forEach((obstacle) => {
      if (
        playerX < obstacle.x + OBSTACLE_WIDTH &&
        playerX + PLAYER_WIDTH > obstacle.x &&
        playerY < obstacle.y + OBSTACLE_HEIGHT &&
        playerY + PLAYER_HEIGHT > obstacle.y
      ) {
        endGame();
      }
    });
  };

  const endGame = () => {
    playSound('gameOver');
    setGameState(GAME_STATES.GAME_OVER);
    setGameOverMessage(GAME_OVER_MESSAGES[Math.floor(Math.random() * GAME_OVER_MESSAGES.length)]);
    if (subscription) {
      subscription.remove();
      setSubscription(null);
    }
  };

  // Check if a new obstacle would overlap with existing ones
  const wouldOverlap = (newX, newY, existingObstacles) => {
    return existingObstacles.some((obstacle) => {
      const horizontalOverlap = 
        (newX < obstacle.x + OBSTACLE_WIDTH + MIN_OBSTACLE_SPACING) &&
        (newX + OBSTACLE_WIDTH + MIN_OBSTACLE_SPACING > obstacle.x);
      const verticalOverlap = 
        (newY < obstacle.y + OBSTACLE_HEIGHT + MIN_OBSTACLE_SPACING) &&
        (newY + OBSTACLE_HEIGHT + MIN_OBSTACLE_SPACING > obstacle.y);
      return horizontalOverlap && verticalOverlap;
    });
  };

  // Game loop for obstacles and bullets
  useEffect(() => {
    if (gameState !== GAME_STATES.PLAYING) return;

    const interval = setInterval(() => {
      // Move bullets up
      setBullets((prevBullets) =>
        prevBullets
          .map((bullet) => ({ ...bullet, y: bullet.y - 15 }))
          .filter((bullet) => bullet.y + BULLET_HEIGHT > 0)
      );

      // Move obstacles down and spawn new ones
      setObstacles((prevObstacles) => {
        // First, move existing obstacles
        const moved = prevObstacles
          .map((obstacle) => ({ ...obstacle, y: obstacle.y + 5 }))
          .filter((obstacle) => obstacle.y < gameAreaHeight);
        
        // Check if obstacles hit bottom
        moved.forEach((obstacle) => {
          if (obstacle.y + OBSTACLE_HEIGHT >= gameAreaHeight - PLAYER_HEIGHT - playerBottomOffset) {
            endGame();
          }
        });
        
        // Try to spawn a new obstacle (without overlapping)
        if (Math.random() < 0.03) {
          // Try to find a valid position that doesn't overlap
          let attempts = 0;
          let validPosition = false;
          let randomX = 0;
          
          while (!validPosition && attempts < 20) {
            const minX = 0;
            const maxX = gameAreaWidth - OBSTACLE_WIDTH;
            randomX = Math.random() * (maxX - minX) + minX;
            
            // Check if this position would overlap with moved obstacles
            if (!wouldOverlap(randomX, -OBSTACLE_HEIGHT, moved)) {
              validPosition = true;
            }
            attempts++;
          }
          
          // Only spawn if we found a valid position
          if (validPosition) {
            const obstacleType = OBSTACLE_TYPES[Math.floor(Math.random() * OBSTACLE_TYPES.length)];
            
            const newObstacle = {
              x: randomX,
              y: -OBSTACLE_HEIGHT,
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              emoji: obstacleType.emoji,
              image: obstacleType.image, // Will be null until you add images
              color: obstacleType.color,
              audioFile: obstacleType.audioFile,
              name: obstacleType.name,
            };
            return [...moved, newObstacle];
          }
        }
        
        return moved;
      });

      // Check collisions
      checkCollisions();
    }, 16); // ~60fps

    return () => clearInterval(interval);
  }, [gameState, obstacles, playerX, bullets]);

  // Accelerometer setup - properly aligned for tilt control
  useEffect(() => {
    if (gameState !== GAME_STATES.PLAYING) {
      if (subscription) {
        subscription.remove();
        setSubscription(null);
      }
      return;
    }

    Accelerometer.setUpdateInterval(50); // Faster updates for smoother movement
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      // Use x-axis for horizontal movement (tilt left/right)
      // Negative x means tilt left, positive x means tilt right
      // Adjust sensitivity and direction as needed
      const sensitivity = 15; // Increase for more sensitive controls
      const move = -x * sensitivity; // Negative to make tilt left move left
      
      setPlayerX((prevX) => {
        const newX = prevX + move;
        return Math.max(0, Math.min(newX, gameAreaWidth - PLAYER_WIDTH));
      });
    });
    
    setSubscription(sub);

    return () => {
      if (sub) {
        sub.remove();
      }
    };
  }, [gameState]);

  const renderStartScreen = () => (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.screenContainer}>
        <Text style={styles.title}>🔥 MEME DODGER 🔥</Text>
        <Text style={styles.subtitle}>Survive the Memes!</Text>
        <Text style={styles.instructionText}>Tilt to move • Tap to shoot</Text>
        <TouchableOpacity style={styles.button} onPress={startGame}>
          <Text style={styles.buttonText}>🚀 START GAME 🚀</Text>
        </TouchableOpacity>
        <Text style={styles.hintText}>💀 Don't let the memes hit you! 💀</Text>
      </View>
    </SafeAreaView>
  );

  const renderGameOverScreen = () => (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.screenContainer}>
        <Text style={styles.gameOverTitle}>GAME OVER</Text>
        <Text style={styles.gameOverMessage}>{gameOverMessage}</Text>
        <Text style={styles.scoreText}>Final Score: {score} 🎯</Text>
        <TouchableOpacity style={styles.button} onPress={startGame}>
          <Text style={styles.buttonText}>🔄 TRY AGAIN 🔄</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );

  const renderGameScreen = () => (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <TouchableOpacity 
        activeOpacity={1} 
        onPress={handleBullet} 
        style={styles.gameTouchArea}
      >
        <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <Text style={[styles.scoreDisplay, { top: insets.top + 10 }]}>Score: {score} 🎯</Text>
          <Text style={[styles.instruction, { top: insets.top + 50 }]}>Tap to shoot!</Text>
          
          <View style={[styles.player, { left: playerX, bottom: playerBottomOffset }]} />
          
          {bullets.map((bullet) => (
            <View
              key={bullet.id}
              style={[styles.bullet, { left: bullet.x, top: bullet.y + insets.top }]}
            />
          ))}
          
          {obstacles.map((obstacle) => (
            <View
              key={obstacle.id}
              style={[
                styles.obstacle, 
                { 
                  left: obstacle.x, 
                  top: obstacle.y + insets.top,
                  backgroundColor: obstacle.color || '#FF4500',
                  borderColor: obstacle.color || '#FF4500',
                }
              ]}
            >
              {obstacle.image ? (
                <Image 
                  source={obstacle.image} 
                  style={styles.obstacleImage}
                  resizeMode="cover"
                />
              ) : (
                <Text style={styles.obstacleEmoji}>{obstacle.emoji}</Text>
              )}
            </View>
          ))}
          
          <StatusBar style="light" />
        </View>
      </TouchableOpacity>
    </SafeAreaView>
  );

  return (
    <>
      {gameState === GAME_STATES.START && renderStartScreen()}
      {gameState === GAME_STATES.PLAYING && renderGameScreen()}
      {gameState === GAME_STATES.GAME_OVER && renderGameOverScreen()}
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#000000", // Black
  },
  container: {
    flex: 1,
    backgroundColor: "#000000", // Black
    width: screenWidth,
    position: 'relative',
  },
  gameTouchArea: {
    flex: 1,
    width: screenWidth,
  },
  screenContainer: {
    flex: 1,
    backgroundColor: "#000000", // Black
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  title: {
    color: "#FFFFFF", // White
    fontSize: 42,
    fontWeight: "bold",
    fontFamily: "Courier",
    marginBottom: 20,
    textAlign: "center",
  },
  subtitle: {
    color: "#FFFFFF", // White
    fontSize: 24,
    fontFamily: "Courier",
    marginBottom: 30,
    textAlign: "center",
  },
  instruction: {
    position: "absolute",
    left: 20,
    color: "#FFFFFF", // White
    fontSize: 16,
    fontFamily: "Courier",
    textAlign: "left",
  },
  instructionText: {
    color: "#FFFFFF", // White
    fontSize: 18,
    fontFamily: "Courier",
    marginBottom: 40,
    textAlign: "center",
  },
  hintText: {
    color: "#FFFFFF", // White
    fontSize: 18,
    fontFamily: "Courier",
    marginTop: 40,
    textAlign: "center",
  },
  button: {
    backgroundColor: "#FFFFFF", // White
    paddingHorizontal: 50,
    paddingVertical: 18,
    borderRadius: 30,
    marginTop: 20,
    borderWidth: 2,
    borderColor: "#000000", // Black
  },
  buttonText: {
    color: "#000000", // Black
    fontSize: 22,
    fontWeight: "bold",
    fontFamily: "Courier",
  },
  player: {
    position: "absolute",
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    backgroundColor: "#FFFFFF", // White
    borderRadius: 50,
    borderWidth: 2,
    borderColor: "#000000", // Black
  },
  scoreDisplay: {
    position: "absolute",
    left: 20,
    color: "#FFFFFF", // White
    fontSize: 24,
    fontWeight: "bold",
    fontFamily: "Courier",
  },
  bullet: {
    position: "absolute",
    width: BULLET_WIDTH,
    height: BULLET_HEIGHT,
    backgroundColor: "#FFFFFF", // White
    borderWidth: 2,
    borderColor: "#000000", // Black
    borderRadius: 50,
  },
  obstacle: {
    position: "absolute",
    width: OBSTACLE_WIDTH,
    height: OBSTACLE_HEIGHT,
    borderWidth: 2,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    borderColor: "#FFFFFF", // White
  },
  obstacleEmoji: {
    fontSize: 32,
  },
  obstacleImage: {
    width: OBSTACLE_WIDTH,
    height: OBSTACLE_HEIGHT,
    borderRadius: 12,
  },
  gameOverTitle: {
    color: "#FFFFFF", // White
    fontSize: 48,
    fontWeight: "bold",
    fontFamily: "Courier",
    marginBottom: 20,
    textAlign: "center",
  },
  gameOverMessage: {
    color: "#FFFFFF", // White
    fontSize: 28,
    fontWeight: "bold",
    fontFamily: "Courier",
    marginBottom: 30,
    textAlign: "center",
    paddingHorizontal: 20,
  },
  scoreText: {
    color: "#FFFFFF", // White
    fontSize: 26,
    fontFamily: "Courier",
    marginBottom: 40,
    textAlign: "center",
    fontWeight: "bold",
  },
});
