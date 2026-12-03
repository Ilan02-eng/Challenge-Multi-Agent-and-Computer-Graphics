from mesa.discrete_space import CellAgent, FixedAgent
import networkx as nx

def manhattan(a,b):
    return abs(a[0]-b[0])+abs(a[1]-b[1])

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
        self.destination =None
        self.path =[]

    def plan(self):
        self.destination =self.model.choose_destination()
        try:
            nodes =nx.astar_path(self.model.graph,self.cell.coordinate, self.destination.coordinate, heuristic=manhattan,)
            self.path = nodes[1:]
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            self.destination = None
            self.path = []

    def move(self):
        if len(self.path)== 0:
            self.plan()
            if len(self.path) == 0:
                return
            
        next_cell =self.model.grid[self.path[0]]

        for agent in next_cell.agents:
            if isinstance(agent,Traffic_Light) and not agent.state:
                return
            if isinstance(agent,Car):
                return

        self.cell = next_cell
        self.path.pop(0)

        if len(self.path) == 0:
            self.arrive()

    def arrive(self):
        self.remove()

    def step(self):
        self.move()
    
class Prey(Car):
    """prey agent, right  now just follows roads like any other car"""
    def arrive(self):
        self.model.prey_created -=1
        super().arrive()

class Predator (Car):
    """predator"""
    def arrive(self):
        super().arrive()
        #a new predato appears randomly when the first one arrives
        self.model.spawn_predator()

#NO TOCAR:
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
