from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
import json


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

        road_cells = [
            cell for cell in self.grid.all_cells.cells
            if any (isinstance(a,Road) for a in cell.agents)
        ]
        self.random.shuffle(road_cells)
        #se crea un depredador
        Predator(self,road_cells[0])

        #se crean los agentes
        self.corners = [
            self.grid[(0,0)],
            self.grid[(self.width-1,0)],
            self.grid[(0,self.height -1)],
            self.grid[(self.width-1, self.height -1)],
        ]
        self.prey_created = 0
        self.spawn_interval = 3
        self.spawn_prey()

        self.running = True


    def spawn_prey(self):
        #creates prey in the corners
        for corner in self.corners:
            if self.prey_created<self.num_agents and not any(isinstance(a, Car) for a in corner.agents):
                Prey(self, corner)
                self.prey_created += 1

    def step(self):
        if self.steps % self.spawn_interval == 0:
            self.spawn_prey()
        self.agents.shuffle_do("step")
        """Advance the model by one step."""

