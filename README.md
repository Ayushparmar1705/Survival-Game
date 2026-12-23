# MASTER GAME DEVELOPMENT PROMPT
## Project: Hearthlands – Rise of a New Kingdom

### 1. Project Objective

Build a complete, playable, visually immersive medieval village-building and survival simulation game inspired by the gameplay genre of Life is Feudal: Forest Village.

The game must have its own original identity, characters, buildings, environments, UI, animations, mechanics and visual assets.

The goal is to allow players to establish a small medieval settlement, manage villagers, collect resources, construct buildings, cultivate farms, survive changing weather conditions and expand their village into a prosperous kingdom.

This must be a fully functional browser-based game, not just a static website or visual prototype.

### 2. Technology Requirements

Use the following technologies:

- HTML5
- CSS3
- JavaScript (ES6+)
- Canvas API or an appropriate browser-based rendering library.
- Three.js if a 3D environment is suitable for the existing project.
- LocalStorage or IndexedDB for persistent game saves.

Important:
- First inspect my existing project and understand its current structure.
- Do not replace or unnecessarily restructure my existing project.
- Reuse existing components and code wherever possible.
- Keep game logic modular and maintainable.
- Avoid unnecessary dependencies.
- The game must work in modern desktop browsers.
- Make the game responsive, but prioritize desktop gameplay.

### 3. Game Environment and Visual Design

Create an original medieval fantasy environment.

The world should contain:

- Large green grasslands.
- Dense forests with different tree varieties.
- Rivers and lakes.
- Rocky hills and mountains.
- Open farming areas.
- Natural roads and pathways.
- Small streams and water sources.
- Different terrain elevations.
- Wildlife habitats.

Visual quality:
- Beautiful medieval strategy game atmosphere.
- Detailed buildings and natural environments.
- Smooth character movement.
- Natural-looking trees and vegetation.
- Dynamic shadows and lighting where supported.
- Day and night transitions.
- Atmospheric fog and environmental effects.

Use original assets or properly licensed assets. Never copy the original game's models, textures, characters, artwork or sounds.

### 4. Village Population System

Create a functional villager simulation.

Each villager should have:

- Unique name.
- Unique appearance.
- Age.
- Gender.
- Profession.
- Health.
- Hunger.
- Energy.
- Happiness.
- Warmth.
- Productivity.
- Current task.
- Home location.

Create different character types:

1. Farmer
2. Woodcutter
3. Builder
4. Hunter
5. Fisherman
6. Gatherer
7. Blacksmith
8. Carpenter
9. Merchant
10. General villager

Villager functionality:

- Villagers automatically move around the settlement.
- Villagers must find food.
- Villagers return to their houses to rest.
- Workers travel to assigned workplaces.
- Builders contribute materials and work toward construction.
- Farmers plant and harvest crops.
- Woodcutters collect timber.
- Hunters collect meat and animal products.
- Villagers should react to weather and environmental conditions.
- Villagers should become less productive when hungry, sick or exhausted.

Implement basic pathfinding and collision avoidance so villagers do not continuously walk through buildings or get stuck.

### 5. Building and Construction System

Create a fully functional building placement system.

The player must be able to:

- Open a construction menu.
- Select a building.
- Preview its placement.
- Rotate the building.
- Place it on suitable terrain.
- Cancel placement.
- See construction costs.
- Construct buildings using available resources.
- Upgrade buildings where supported.
- Demolish buildings and recover a configurable portion of resources.

Create original building categories.

**Residential Buildings**
- Forest Cottage
- Timber House
- Stone Cottage
- Family House
- Large Manor
- Worker Hostel

**Resource Buildings**
- Woodcutter Camp
- Stone Quarry
- Lumber Mill
- Hunting Lodge
- Fishing Hut
- Gathering Shelter

**Food Buildings**
- Wheat Farm
- Vegetable Farm
- Orchard
- Bakery
- Windmill
- Animal Pasture
- Storage Barn

**Production Buildings**
- Blacksmith
- Carpenter Workshop
- Tailor Workshop
- Tool Workshop

**Community Buildings**
- Village Hall
- Marketplace
- Well
- Medical Hut
- School
- Tavern

**Infrastructure**
- Dirt Roads
- Stone Roads
- Bridges
- Storage Areas
- Fences

Every building must have its own appearance, construction cost, function and production behavior.

### 6. Resource Management System

Create a real resource economy.

Track the following resources:

- Wood
- Stone
- Food
- Wheat
- Vegetables
- Fruits
- Meat
- Fish
- Water
- Firewood
- Tools
- Clothing
- Gold

Every resource must have:

- Current quantity.
- Storage capacity.
- Production rate.
- Consumption rate.
- Collection source.

Resources should be consumed and produced through actual gameplay systems.

Examples:

- Houses require wood and stone to construct.
- Farms produce food after a growing period.
- Woodcutters collect wood from forests.
- Builders consume construction materials.
- Villagers consume food every game day.
- Firewood is consumed more quickly during winter.
- Workshops transform raw materials into useful products.

Prevent players from constructing buildings if they do not have sufficient resources.

### 7. Farming and Food Production

Implement a complete farming simulation.

Include:

- Different crop types.
- Field preparation.
- Seed planting.
- Crop growth.
- Irrigation.
- Harvesting.
- Seasonal crop requirements.
- Soil moisture.
- Crop health.
- Harvest storage.

Crop varieties:

- Wheat
- Barley
- Carrots
- Cabbage
- Potatoes
- Beans

Fruit production:

- Apple trees
- Pear trees
- Berry bushes

Each crop should have a configurable growth duration and suitable growing conditions.

Weather must affect agricultural production.

### 8. Dynamic Weather System

Create a realistic weather simulation.

Weather conditions:

- Sunny
- Cloudy
- Rainy
- Heavy Rain
- Thunderstorm
- Fog
- Snow
- Blizzard
- Drought
- Windy

Weather must affect actual gameplay.

Examples:

- Rain increases soil moisture.
- Heavy rainfall can cause flooding.
- Drought reduces crop growth.
- Snow covers the terrain.
- Cold weather increases firewood consumption.
- Thunderstorms can damage buildings.
- Fog reduces environmental visibility.
- Wind affects environmental vegetation and atmospheric effects.

Implement weather transitions instead of instantly switching between weather conditions.

Display:
- Current weather.
- Temperature.
- Wind conditions.
- Weather forecast.
- Environmental effects.

### 9. Four Seasons System

Implement four dynamic seasons.

**Spring**
- Snow melts.
- Farming becomes available.
- Vegetation begins growing.
- River water levels can increase.

**Summer**
- Crops grow rapidly.
- High temperatures.
- Possible drought.
- Increased water requirements.

**Autumn**
- Harvest season.
- Falling leaves.
- Cooler temperatures.
- Villagers prepare winter supplies.

**Winter**
- Snow-covered environment.
- Freezing temperatures.
- Increased firewood consumption.
- Farming becomes restricted.
- Villagers require warm clothing.
- Food shortages become dangerous.

Seasons must automatically progress based on the game calendar.

### 10. Survival and Health System

Implement a survival simulation.

Track:
- Hunger.
- Health.
- Energy.
- Warmth.
- Nutrition.
- Happiness.
- Disease.

Gameplay:

- Food shortages reduce villager health.
- Poor nutrition can cause illness.
- Cold temperatures increase health risks.
- Exhausted villagers work more slowly.
- Medical buildings help treat sick villagers.
- Adequate food, housing and clothing improve survival.

### 11. Population Growth and Family System

Villagers should be able to:

- Find residential housing.
- Form families.
- Have children.
- Age over time.
- Become adults.
- Join the workforce.
- Retire from demanding jobs.
- Die from old age or gameplay-related survival conditions.

Population growth must depend on housing capacity, food availability, health and happiness.

### 12. Wildlife and Forest Ecosystem

Create a dynamic ecosystem.

Include:
- Deer
- Rabbits
- Wolves
- Foxes
- Birds
- Fish

Wildlife should move naturally through the environment.

Implement:
- Hunting.
- Fishing.
- Animal population changes.
- Forest regeneration.
- Tree harvesting.
- Berry and mushroom gathering.

Excessive hunting and deforestation should reduce available natural resources.

### 13. Economy and Village Management

Create an interactive management system.

The player must be able to:

- Assign professions.
- Increase or decrease workforce.
- Manage food production.
- Manage storage.
- Monitor resource consumption.
- Set production priorities.
- Expand residential capacity.
- Track village population.
- Monitor economic performance.

Create a village statistics panel containing:

- Total population.
- Available workers.
- Unemployed villagers.
- Total buildings.
- Food reserves.
- Resource reserves.
- Average happiness.
- Overall village health.

### 14. Natural Disaster System

Introduce occasional natural disasters.

Examples:

- Lightning strikes.
- Forest fires.
- Flooding.
- Severe storms.
- Extreme cold.

Disasters must have actual consequences and should be configurable in game difficulty settings.

Allow players to repair damaged buildings and recover from disasters.

### 15. Game Camera and Controls

Implement a smooth strategic camera.

Required controls:

- WASD or arrow keys: Move camera.
- Mouse wheel: Zoom in/out.
- Right mouse drag: Pan camera.
- Q/E: Rotate camera if supported.
- Left click: Select objects.
- Escape: Close menus or cancel placement.

Provide:

- Bird's-eye village view.
- Building selection.
- Villager selection.
- Resource inspection.
- Construction placement.

Optional advanced feature:
Allow players to switch to a first-person or third-person villager exploration mode if the selected rendering technology and existing architecture support it.

Do not fake this feature with a simple camera zoom.

### 16. User Interface and HUD

Design a modern medieval strategy interface.

Top HUD:
- Current season.
- Game date.
- Population.
- Food.
- Wood.
- Stone.
- Gold.
- Weather.

Left sidebar:
- Construction.
- Population.
- Farming.
- Resources.
- Economy.

Right sidebar:
- Selected villager information.
- Selected building information.
- Production statistics.

Bottom toolbar:
- Pause.
- Play.
- Speed x2.
- Speed x3.
- Game notifications.

Include:
- Building information popups.
- Resource tooltips.
- Confirmation dialogs.
- Notifications.
- Settings menu.
- Help and tutorial system.

Make the interface clean, readable and visually consistent.

### 17. Game Time and Simulation

Create a working game clock.

Include:
- Pause.
- Normal speed.
- 2x speed.
- 3x speed.

Game time should control:
- Villager activities.
- Crop growth.
- Resource production.
- Food consumption.
- Weather transitions.
- Seasons.
- Population aging.
- Building construction.

Use a centralized simulation clock rather than unrelated timers for each system.

### 18. Save and Load System

Implement persistent game storage.

Requirements:

- Save game.
- Load previous game.
- Automatic save.
- Multiple save slots if practical.
- Store village structures.
- Store villager information.
- Store resource inventory.
- Store current season.
- Store weather state.
- Store game progression.

Use LocalStorage for a simple initial implementation or IndexedDB for larger save data.

Include save versioning and basic validation.

Refreshing the browser must not automatically destroy the player's progress.

### 19. Tutorial and Onboarding

Create an introductory tutorial.

Guide the player through:

1. Starting a new settlement.
2. Constructing the first house.
3. Gathering wood.
4. Building a farm.
5. Assigning workers.
6. Producing food.
7. Expanding the population.
8. Preparing for winter.

Provide clear objectives and completion feedback.

### 20. Game Performance and Stability

The game must:

- Run smoothly in modern browsers.
- Avoid unnecessary rendering operations.
- Use efficient update loops.
- Avoid memory leaks.
- Handle large villager populations carefully.
- Use object pooling where appropriate.
- Optimize environmental rendering.
- Support different desktop resolutions.
- Display useful errors instead of silently failing.

Implement a configurable simulation quality setting.

### 21. Deployment Requirements

Prepare the complete project for live deployment.

Requirements:

- No hardcoded localhost dependencies.
- Correct asset paths.
- No missing images or scripts.
- No console errors.
- No broken navigation.
- Correct production build configuration if a build tool is used.
- Working save/load functionality.
- A clear README containing setup and deployment instructions.
- Proper browser compatibility.

If the project uses only HTML, CSS and JavaScript, prepare it for static hosting through GitHub Pages, Netlify or Vercel.

If a backend becomes necessary, document the required environment variables and deployment configuration.

### 22. Development and Testing Rules

Do not create only the visual design.

Every visible gameplay button must work.

Every resource must be connected to its gameplay mechanics.

Every building must have a real purpose.

Every villager must participate in the simulation.

Weather and seasons must change actual gameplay.

Save and load must preserve the game state.

Test the complete game flow:

- Start a new game.
- Construct a building.
- Assign villagers.
- Collect resources.
- Grow crops.
- Advance game time.
- Experience weather changes.
- Progress through seasons.
- Save the game.
- Refresh the browser.
- Load the saved game.

Fix all critical errors before considering the game complete.

### 23. Implementation Strategy

Develop the game in the following stages:

Phase 1: Core game engine, world rendering, camera and controls.

Phase 2: Village construction and building placement.

Phase 3: Villager AI, movement and professions.

Phase 4: Resource management and production.

Phase 5: Farming, crops and food systems.

Phase 6: Dynamic weather and four seasons.

Phase 7: Survival, health and population growth.

Phase 8: Wildlife, disasters and economy.

Phase 9: HUD, tutorials, save/load and settings.

Phase 10: Performance optimization, testing and production deployment.

Do not stop after completing the first phase.

Complete the stages incrementally while keeping the project playable at each stage.

### FINAL EXPECTATION

Deliver a complete, original medieval village-building and survival game that players can open in their browser and actually play.

Prioritize functional gameplay, believable simulation, attractive environments, meaningful progression and a polished user experience.

Do not leave major systems as placeholders.

Do not use fake buttons or static resource counters.

Do not copy copyrighted assets or reproduce the original game's branding.

The final result must be a working game, not just a landing page, concept design or screenshot.