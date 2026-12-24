import pygame
import random
import sys

# Define colors
white = (255, 255, 255)
yellow = (255, 255, 102)
black = (0, 0, 0)
red = (213, 50, 80)
green = (0, 255, 0)
blue = (50, 153, 213)

# Set the dimensions of the game window
dis_width = 800
dis_height = 600

# The display, created in main()
dis = None

# Set the snake block size and speed
snake_block = 20
start_speed = 5  # steps per second; 5 instead of 10 makes the snake slower
snake_speed = start_speed

# Rainbow color palette
rainbow_colors = [
    (255, 0, 127),  # Pink - only pink for now ;)
    #(255, 255, 0),  # Yellow
    #(144, 238, 144),  # Light Green
    # Add more colors as desired
]

# Function to draw the snake
def our_snake(snake_block, snake_list):
    for i, x in enumerate(snake_list):
        color = rainbow_colors[i % len(rainbow_colors)]  # Cycle through the rainbow colors
        pygame.draw.rect(dis, color, [x[0], x[1], snake_block, snake_block])

# Fruit colors
fruit_colors = [
    (255, 165, 0),  # Orange
    (0, 0, 255),    # Blue
    (0, 255, 255),  # Cyan
]

# Function to spawn a new fruit
def spawn_fruit():
    if len(fruits) < 3:  # Limit to 3 fruits
        x = round(random.randrange(0, dis_width - snake_block) / snake_block) * snake_block
        y = round(random.randrange(0, dis_height - snake_block) / snake_block) * snake_block
        color = random.choice(fruit_colors)
        fruits.append({'pos': (x, y), 'color': color})
        #print(fruits)

# Initial fruits list
fruits = []

# Main game loop
def gameLoop():
    global  snake_speed # Add this line to declare snake_speed as non-local
    game_over = False
    game_close = False

    # Every new game starts slow and with new fruits
    snake_speed = start_speed
    fruits.clear()

    # Starting position of the snake
    x1 = dis_width / 2
    y1 = dis_height / 2

    # When the snake moves
    x1_change = 0
    y1_change = 0

    # Define the snake length and list
    snake_List = []
    Length_of_snake = 1

    # Initial spawn of fruits
    while len(fruits) < 3:
        spawn_fruit()

    # Game loop
    while not game_over:
        while game_close == True:
            dis.fill(blue)
            font_style = pygame.font.SysFont(None, 50)
            mesg = font_style.render("You Lost! Press (P)lay Again or (Q)uit", True, red)
            dis.blit(mesg, [dis_width / 6, dis_height / 3])

            pygame.display.update()

            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    game_over = True
                    game_close = False
                if event.type == pygame.KEYDOWN:
                    if event.key == pygame.K_q:
                        game_over = True
                        game_close = False
                    if event.key == pygame.K_p:
                        gameLoop()

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                game_over = True
            if event.type == pygame.KEYDOWN:
                if event.key == pygame.K_LEFT:
                    x1_change = -snake_block
                    y1_change = 0
                elif event.key == pygame.K_RIGHT:
                    x1_change = snake_block
                    y1_change = 0
                elif event.key == pygame.K_UP:
                    y1_change = -snake_block
                    x1_change = 0
                elif event.key == pygame.K_DOWN:
                    y1_change = snake_block
                    x1_change = 0
                elif event.key == pygame.K_SPACE:  # Press space for double speed
                    snake_speed = snake_speed * 2
                elif event.key == pygame.K_RETURN:  # Press enter to pause
                    pause = True
                    while pause:
                        for event in pygame.event.get():
                            if event.type == pygame.QUIT:
                                game_over = True
                                pause = False
                            if event.type == pygame.KEYDOWN:
                                if event.key == pygame.K_RETURN:
                                    pause = False

        # Move the snake; at an edge it comes back on the opposite side
        x1 = (x1 + x1_change) % dis_width
        y1 = (y1 + y1_change) % dis_height
        dis.fill(blue)

        snake_Head = []
        snake_Head.append(x1)
        snake_Head.append(y1)
        snake_List.append(snake_Head)
        if len(snake_List) > Length_of_snake:
            del snake_List[0]

        for x in snake_List[:-1]:
            if x == snake_Head:
                game_close = True

        our_snake(snake_block, snake_List)

        # Spawn new fruit randomly
        if random.randint(1, 20) == 1:  # Adjust the probability as needed
            spawn_fruit()

        # Draw the fruits
        for fruit in fruits:
            pygame.draw.rect(dis, fruit['color'], [fruit['pos'][0], fruit['pos'][1], snake_block, snake_block])

        pygame.display.update()

        # Check if the snake has eaten a fruit
        snake_head = (x1, y1)
        for fruit in fruits[:]:  # Iterate over a copy of the list
            if snake_head == fruit['pos']:
                fruits.remove(fruit)  # Remove the eaten fruit
                Length_of_snake += 1  # Increase the length of the snake
                snake_speed = start_speed  # Reset the snake speed

        pygame.time.Clock().tick(snake_speed)

    pygame.quit()
    sys.exit()

def main():
    global dis
    pygame.init()
    dis = pygame.display.set_mode((dis_width, dis_height))
    pygame.display.set_caption('Snake Game for my children')
    gameLoop()

# Start the game
if __name__ == '__main__':
    main()
