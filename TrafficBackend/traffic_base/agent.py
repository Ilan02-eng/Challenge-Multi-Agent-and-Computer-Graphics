from mesa.discrete_space import CellAgent, FixedAgent

class Car(CellAgent):
    """
    Agent used to move randomly now it follows the roads
    """
    def __init__(self, model, cell):
        """
        Creates a new random agent.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.direction =None
        self.turn_probability = 0.3
        self.light_turn_probability = 0.5

    def move(self):
        on_light = False
     
        for agent in self.cell.agents:
            if isinstance(agent,Road):
                self.direction = agent.direction
            elif isinstance(agent, Traffic_Light):
                on_light = True

        x, y= self.cell.coordinate
        if self.direction == "Right":
            candidates = [((x + 1, y), None), ((x, y + 1), "Up"), ((x, y - 1), "Down")]
        elif self.direction == "Left":
            candidates = [((x - 1, y), None), ((x, y + 1), "Up"), ((x, y - 1), "Down")]
        elif self.direction == "Up":
            candidates = [((x, y + 1), None), ((x - 1, y), "Left"), ((x + 1, y), "Right")]
        elif self.direction == "Down":
            candidates = [((x, y - 1), None), ((x - 1, y), "Left"), ((x + 1, y), "Right")]
        else:
            return

        #Only works for any road or trafic light if found infront. Sides recognizes only those that do not contradict movement (Check)
        front_cell = None
        red_light = False
        side_cells = []

        for coordinate, side in candidates:
            if 0 <= coordinate[0] < self.model.width and 0 <= coordinate[1]<self.model.height:
                next_cell = self.model.grid[coordinate]
                for agent in next_cell.agents:
                    if side is None and isinstance(agent, Traffic_Light) and not agent.state:
                        red_light = True
                    elif side is None and isinstance(agent, (Road, Traffic_Light)):
                        front_cell = next_cell
                    elif side is not None and isinstance(agent, Road) and agent.direction == side:
                        side_cells.append(next_cell)

        if red_light:
            return
        if on_light:
            probability = self.light_turn_probability
        else:
            probability = self.turn_probability
            
        #sometimes the car enters the side road:
        if len(side_cells) > 0 and self.random.random() < probability:
            self.cell = self.random.choice(side_cells)
        elif front_cell is not None:
            self.cell = front_cell
        elif len(side_cells) > 0:
            self.cell =self.random.choice(side_cells)



    def step(self):
        #determinesthe new direction it will take
        self.move()
    

class Prey(Car):
    """prey agent, right  now just follows roads like any other car"""

class Predator (Car):
    """predator"""

class Traffic_Light(FixedAgent):
    """
    Traffic light. Where the traffic lights are in the grid.
    """
    def __init__(self, model, cell, state = False, timeToChange = 10):
        """
        Creates a new Traffic light.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
            state: Whether the traffic light is green or red
            timeToChange: After how many step should the traffic light change color 
        """
        super().__init__(model)
        self.cell = cell
        self.state = state
        self.timeToChange = timeToChange

    def step(self):
        """ 
        To change the state (green or red) of the traffic light in case you consider the time to change of each traffic light.
        """
        if self.model.steps % self.timeToChange == 0:
            self.state = not self.state

class Destination(FixedAgent):
    """
    Destination agent. Where each car should go.
    """
    def __init__(self, model, cell):
        """
        Creates a new destination agent
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

class Obstacle(FixedAgent):
    """
    Obstacle agent. Just to add obstacles to the grid.
    """
    def __init__(self, model, cell):
        """
        Creates a new obstacle.
        
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

class Road(FixedAgent):
    """
    Road agent. Determines where the cars can move, and in which direction.
    """
    def __init__(self, model, cell, direction= "Left"):
        """
        Creates a new road.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.direction = direction
