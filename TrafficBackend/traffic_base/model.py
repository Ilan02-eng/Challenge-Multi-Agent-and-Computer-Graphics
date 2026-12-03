from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
import json

import networkx as nx

class CityModel(Model):
    """
    Creates a model based on a city map.

    Args:
        N: Number of agents in the simulation
        seed: Random seed for the model
    """

    def __init__(self, N, seed=42):

        super().__init__(seed=seed)

        # Load the map dictionary. The dictionary maps the characters in the map file to the corresponding agent.
        dataDictionary = json.load(open("city_files/mapDictionary.json"))

        self.num_agents = N
        self.unlimited = False
        self.predator_enabled = True 
        self.traffic_lights = []

        # Load the map file. The map file is a text file where each character represents an agent.
        with open("city_files/2025_base.txt") as baseFile:
            lines = baseFile.readlines()
            self.width = len(lines[0].strip())
            self.height = len(lines)

            self.grid = OrthogonalMooreGrid(
                [self.width, self.height], capacity=100, torus=False
            )

            # Goes through each character in the map file and creates the corresponding agent.
            for r, row in enumerate(lines):
                for c, col in enumerate(row.strip()):

                    cell = self.grid[(c, self.height - r - 1)]

                    if col in ["v", "^", ">", "<"]:
                        agent = Road(self, cell, dataDictionary[col])

                    elif col in ["S", "s"]:
                        agent = Traffic_Light(
                            self,
                            cell,
                            False if col == "S" else True,
                            int(dataDictionary[col]),
                        )
                        self.traffic_lights.append(agent)

                    elif col == "#":
                        agent = Obstacle(self, cell)

                    elif col == "D":
                        agent = Destination(self, cell)

        self.road_cells = [
            cell for cell in self.grid.all_cells.cells
            if any (isinstance(a,Road) for a in cell.agents)
        ]
        self.destinations = [
            cell for cell in self.grid.all_cells.cells
            if any(isinstance(a,Destination) for a in cell.agents)
        ]
        self.graph =self.build_graph()
        #se crea un depredador
        self.spawn_predator()

        #se crean los agentes
        self.corners = [
            self.grid[(0,0)],
            self.grid[(self.width-1,0)],
            self.grid[(0,self.height -1)],
            self.grid[(self.width-1, self.height -1)],
        ]
        self.prey_created = 0
        self.prey_arrived = 0
        self.prey_eaten = 0
        self.spawn_interval = 3
        self.spawn_prey()

        self.running = True

    def spawn_predator(self):
        #creates the predator in a random road cell
        if not self.predator_enabled:
            return
        Predator(self,self.random.choice(self.road_cells))

    def set_predator(self,enabled):
        self.predator_enabled = enabled
        predators = [a for a in self.agents if isinstance(a,Predator)]
        if not enabled:
            for predator in predators:
                predator.remove()
        elif len(predators)== 0:
            self.spawn_predator()

    def choose_destination(self):
        taken = [a.destination for a in self.agents if isinstance(a,Car)]
        free = [d for d in self.destinations if d not in taken]
        if len(free)== 0:
            free =self.destinations
        return self.random.choice(free)
    
    def cell_in_direction (self,cell,direction):
        x,y = cell.coordinate
        if direction == "Right":
            x+=1
        elif direction == "Left":
            x-=1
        elif direction =="Up":
            y+=1
        elif direction == "Down":
            y -= 1

        if 0<= x < self.width and 0<= y < self.height:
            return self.grid[(x,y)]
        return None
    
    def build_graph(self):
        #Grafo with A star
        graph = nx.DiGraph()
        vertical =["Up", "Down"]

        for cell in self.grid.all_cells.cells:
            #checks if cell has a road or a traffic light
            direction = None
            is_light = False
            for agent in cell.agents:
                if isinstance(agent,Road):
                    direction = agent.direction
                elif isinstance(agent,Traffic_Light):
                    is_light = True
            if direction is None and not is_light:
                continue
            graph.add_node(cell.coordinate)

            for side in ["Up", "Down", "Left", "Right"]:
                next_cell =self.cell_in_direction(cell, side)
                if next_cell is None:
                    continue

                for agent in next_cell.agents:
                    if isinstance(agent, Destination):
                        graph.add_edge(cell.coordinate, next_cell.coordinate)
                    elif isinstance (agent, Traffic_Light):
                        if side == direction:
                            graph.add_edge(cell.coordinate,next_cell.coordinate)
                    elif isinstance(agent,Road):
                        comes_against = self.cell_in_direction(next_cell, agent.direction) == cell

                        if is_light and not comes_against:
                            graph.add_edge(cell.coordinate, next_cell.coordinate)
                        elif side == direction and not comes_against:
                            graph.add_edge(cell.coordinate, next_cell.coordinate)
                        elif direction is not None and (direction in vertical) != (side in vertical) and agent.direction == side:
                            graph.add_edge(cell.coordinate, next_cell.coordinate)

        return graph

            
    def spawn_prey(self):
        #creates prey in the corners
        for corner in self.corners:
            if (self.prey_created or self.unlimited < self.num_agents) and not any(isinstance(a, Car) for a in corner.agents):
                Prey(self, corner)
                self.prey_created += 1

    def step(self):
        if self.steps % self.spawn_interval == 0:
            self.spawn_prey()
        self.agents.select(lambda agent: isinstance(agent, Traffic_Light)).shuffle_do("step")
        self.agents.select(lambda agent: isinstance(agent, Predator)).shuffle_do("step")
        self.agents.select(lambda agent: isinstance(agent, Prey)).shuffle_do("step")
        self.agents.select(
            lambda agent: isinstance(agent, Car)
            and not isinstance(agent, (Predator, Prey))
        ).shuffle_do("step")
        """Advance the model by one step."""

