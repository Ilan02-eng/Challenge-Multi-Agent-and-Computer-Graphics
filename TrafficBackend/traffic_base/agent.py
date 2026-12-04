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
        self.movement_path = [cell.coordinate]

    def plan(self):
        self.destination =self.model.choose_destination()
        self.calculate_path()

    def calculate_path(self):
        try:
            nodes =nx.astar_path(self.model.graph,self.cell.coordinate, self.destination.coordinate, heuristic=manhattan,)
            self.path = nodes[1:]
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            self.destination = None
            self.path = []

    def move(self):
        if len(self.path)== 0:
            if self.destination is None:
                self.plan()
            else:
                self.calculate_path()
            if len(self.path) == 0:
                return

        next_cell =self.model.grid[self.path[0]]

        for agent in next_cell.agents:
            if isinstance(agent,Traffic_Light) and not agent.state:
                return
            if isinstance(agent,Car):
                return
        self.cell = next_cell
        self.movement_path.append(next_cell.coordinate)
        self.path.pop(0)

        if len(self.path)==0:
            self.arrive()

    def arrive(self):
        self.remove()

    def step(self):
        self.move()

class Prey(Car):
    """prey agent"""
    def __init__(self, model, cell):

        super().__init__(model, cell)

        self.vision = 7

    def distance_to_predator (self,coordinate):
        closest = None
        for agent in self.model.agents:
            if isinstance(agent,Predator):
                distance = manhattan(coordinate, agent.cell.coordinate)
                if closest is None or distance <closest:
                    closest = distance
        return closest

    def flee(self):
        self.path=[]
        best_distance =self.distance_to_predator(self.cell.coordinate)
        if best_distance is None:
            return
        best_cell = None

        for coordinate in self.model.graph.successors(self.cell.coordinate):
            next_cell = self.model.grid[coordinate]

            blocked = False
            for agent in next_cell.agents:
                if isinstance(agent,Destination):
                    blocked = True
                elif isinstance (agent, Traffic_Light) and not agent.state:
                    blocked = True
                elif isinstance(agent,Car):
                    blocked = True

            distance = self.distance_to_predator(coordinate)
            if not blocked and distance > best_distance:
                best_distance = distance
                best_cell = next_cell
        if best_cell is not None:
            self.cell = best_cell
            self.movement_path.append(best_cell.coordinate)

    def step(self):
        for _ in range(2):
            if self not in self.model.agents:
                return
            distance = self.distance_to_predator(self.cell.coordinate)
            if distance is not None and distance <= self.vision:
                self.flee()
            else:
                self.move()
    def arrive(self):
        self.model.prey_created -=1
        self.model.prey_arrived +=1
        super().arrive()
    def be_eaten(self):

        self.model.prey_created -= 1
        self.model.prey_eaten += 1
        self.remove()



class Predator (Car):
    """predator"""
    def hunt(self):
        nearby_prey = [
            agent for agent in self.model.agents
            if isinstance(agent, Prey)
            and manhattan(self.cell.coordinate, agent.cell.coordinate) <= 1
        ]
        if nearby_prey:
            nearby_prey[0].be_eaten()
            return True
        return False

    def move(self):
        for _ in range(3):
            if self.hunt():
                return

            routes = []
            for target in self.model.agents:
                if not isinstance(target, Prey):
                    continue

                target_coordinate = target.cell.coordinate
                goals = [target_coordinate] if target_coordinate in self.model.graph else [
                    coordinate for coordinate in self.model.graph
                    if manhattan(coordinate, target_coordinate) == 1
                ]
                for goal in goals:
                    try:
                        path = nx.astar_path(
                            self.model.graph,
                            self.cell.coordinate,
                            goal,
                            heuristic=manhattan,
                        )
                    except (nx.NetworkXNoPath, nx.NodeNotFound):
                        continue
                    if len(path) > 1:
                        routes.append((len(path), path))

            if not routes:
                return

            _, path = min(routes, key=lambda route: route[0])
            next_cell = self.model.grid[path[1]]
            prey_in_cell = next(
                (agent for agent in next_cell.agents if isinstance(agent, Prey)),
                None,
            )
            if prey_in_cell is not None:
                prey_in_cell.be_eaten()
                self.cell = next_cell
                self.movement_path.append(next_cell.coordinate)
                return

            for agent in next_cell.agents:
                if isinstance(agent, Traffic_Light) and not agent.state:
                    return
                if isinstance(agent, Car):
                    return
            self.cell = next_cell
            self.movement_path.append(next_cell.coordinate)

    def step(self):
        self.move()

    def arrive(self):
        super().arrive()

        self.model.spawn_predator()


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
