# Dynamic Weather System
## Inspired by Life is Feudal: Forest Village

## 1. Overview

The objective is to implement a realistic and dynamic weather system inspired by Life is Feudal: Forest Village.

Weather should continuously change throughout the game and influence the environment and gameplay.

The system should not be limited to displaying weather icons or animations. Weather conditions must have meaningful effects on the game environment.

**Technology:**
- HTML5
- CSS3
- JavaScript

**Important:** Use the existing project structure. Do not create a new project or reorganize existing files. Integrate the weather functionality into the appropriate existing files and modules.

---

## 2. Seasonal System

Implement four seasons with different environmental conditions.

### Spring
- Moderate temperatures.
- Occasional rainfall.
- Increasing soil moisture.
- Trees and vegetation become greener.
- Snow gradually disappears.
- Farming activities become available.

Suggested temperature: 8°C to 20°C.

### Summer
- Higher temperatures.
- More sunny days.
- Increased evaporation.
- Soil moisture decreases.
- Possibility of drought.
- Occasional thunderstorms.

Suggested temperature: 20°C to 35°C.

### Autumn
- Gradually decreasing temperatures.
- More cloudy and rainy conditions.
- Trees change their colours.
- Harvesting and resource collection become important.
- Preparation for winter.

Suggested temperature: 5°C to 20°C.

### Winter
- Low temperatures.
- Snowfall and possible blizzards.
- Snow accumulation on the environment.
- Frozen soil.
- Farming becomes limited.
- Villagers require heating and warm clothing.

Suggested temperature: -15°C to 5°C.

These temperature ranges are suggested gameplay values, not verified original-game statistics.

---

## 3. Dynamic Weather Conditions

Implement the following weather types:

| Weather | Environmental behaviour |
|---|---|
| Sunny | Bright sunlight and increased evaporation |
| Partly Cloudy | Sunlight with occasional clouds |
| Cloudy | Darker sky and reduced sunlight |
| Light Rain | Light rainfall and increased soil moisture |
| Heavy Rain | Strong rainfall and water accumulation |
| Thunderstorm | Heavy rain, lightning and strong wind |
| Snowfall | Snow particles and snow accumulation |
| Blizzard | Heavy snow and reduced visibility |
| Fog | Reduced environmental visibility |
| Windy | Trees, grass and vegetation move with wind |

Weather must change dynamically based on the current season.

Weather transitions should look natural. For example, sunny weather can gradually become cloudy before rainfall begins.

Avoid sudden visual changes between weather conditions.

---

## 4. Weather Generation Logic

Create a dynamic weather generation mechanism.

Weather selection should depend on:

- Current season.
- Previous weather condition.
- Temperature.
- Weather probability.
- Random environmental variation.

Suggested seasonal weather probabilities:

| Weather | Spring | Summer | Autumn | Winter |
|---|---:|---:|---:|---:|
| Sunny | 25% | 55% | 25% | 15% |
| Cloudy | 25% | 15% | 25% | 20% |
| Rain | 30% | 10% | 30% | 10% |
| Heavy Rain | 10% | 5% | 10% | 5% |
| Thunderstorm | 5% | 10% | 5% | 0% |
| Fog | 5% | 5% | 5% | 5% |
| Snow | 0% | 0% | 0% | 35% |
| Blizzard | 0% | 0% | 0% | 10% |

These are example probabilities and should be adjustable.

Ensure incompatible weather conditions cannot occur. Normalize probabilities if additional weather conditions are added.

Weather should have a duration, and new weather should be generated only when the current weather duration expires.

---

## 5. Temperature System

Temperature should change dynamically according to:

- Current season.
- Time of day.
- Weather condition.
- Environmental variation.

Example:

- Afternoon temperatures should generally be higher.
- Night temperatures should generally be lower.
- Rain should generally reduce temperature.
- Snowfall should occur under suitable cold conditions.
- Summer heat should increase evaporation.

Temperature changes should be gradual.

Suggested temperature effects:

| Temperature | Environmental effect |
|---|---|
| Below 0°C | Frost and possible crop damage |
| 0°C–10°C | Cold conditions |
| 10°C–25°C | Comfortable conditions |
| 25°C–35°C | Hot conditions |
| Above 35°C | Extreme heat |

---

## 6. Humidity and Soil Moisture

Implement two independent environmental values.

### Atmospheric Humidity

Represents moisture in the atmosphere.

Range: 0%–100%.

### Soil Moisture

Represents water available in the ground.

Range: 0%–100%.

Weather interactions:

- Rain increases soil moisture.
- Heavy rain increases moisture faster.
- Sunny weather decreases soil moisture.
- High temperatures increase evaporation.
- Snow contributes moisture when it melts.

Suggested soil moisture levels:

| Moisture | Condition |
|---|---|
| 0–20% | Extremely Dry |
| 21–40% | Dry |
| 41–70% | Normal |
| 71–90% | Wet |
| 91–100% | Waterlogged |

These values should be configurable.

---

## 7. Wind System

Implement realistic wind behaviour.

Display:
- Wind speed in km/h.
- Wind direction.
- Wind intensity.

Suggested wind levels:

| Speed | Condition |
|---|---|
| 0–10 km/h | Calm |
| 11–25 km/h | Light Wind |
| 26–40 km/h | Moderate Wind |
| 41–60 km/h | Strong Wind |
| Above 60 km/h | Severe Wind |

Wind should affect:
- Trees and grass animations.
- Rain direction.
- Snow direction.
- Smoke from chimneys.
- Storm intensity.

Wind animations should become stronger when wind speed increases.

---

## 8. Day and Night Weather Changes

Weather should be integrated with the existing game clock.

Suggested daily cycle:

- 06:00 – Sunrise.
- 12:00 – Afternoon.
- 18:00 – Sunset.
- 22:00 – Night.

Environmental changes:

**Morning**
- Gradually increasing sunlight.
- Possible morning fog.
- Increasing temperature.

**Afternoon**
- Stronger sunlight.
- Higher temperatures.
- Increased evaporation.

**Evening**
- Decreasing sunlight.
- Gradually decreasing temperatures.

**Night**
- Dark environment.
- Cooler temperatures.
- Possible fog or rainfall.

Weather and lighting transitions should be smooth.

Do not create a separate game clock if one already exists.

---

## 9. Visual Weather Effects

Weather should affect the appearance of the entire game environment.

### Sunny
- Bright sky.
- Sunlight effects.
- Natural shadows.
- Green environment.

### Cloudy
- Moving clouds.
- Reduced sunlight.
- Darker environment.

### Rain
- Animated raindrops.
- Rain direction controlled by wind.
- Wet ground appearance.
- Water puddles.
- Darker sky.

### Heavy Rain
- Increased rain particle density.
- Stronger wind.
- More visible water accumulation.
- Reduced visibility.

### Thunderstorm
- Dark clouds.
- Heavy rainfall.
- Random lightning flashes.
- Thunder sound effects, if audio is enabled.
- Strong wind.

### Snowfall
- Animated snow particles.
- Snow accumulation on the ground.
- Snow-covered trees and buildings.
- Reduced temperature.

### Blizzard
- Dense snow particles.
- Strong wind.
- Reduced visibility.
- More intense environmental effects.

### Fog
- Fog overlay.
- Reduced visibility.
- Gradual fog density changes.

### Wind
- Moving tree branches.
- Moving grass.
- Directional rain and snow.
- Animated environmental particles.

All visual effects should be responsive to weather intensity.

---

## 10. Weather Impact on Farming

Weather must influence crop growth.

Each crop should have:
- Minimum temperature.
- Maximum temperature.
- Minimum soil moisture.
- Maximum soil moisture.
- Growth rate.

Gameplay behaviour:

- Suitable temperature and moisture increase crop growth.
- Drought reduces crop growth.
- Excessive moisture can damage crops.
- Frost can damage or destroy crops.
- Snow and frozen ground restrict farming activities.

Do not apply identical weather effects to every crop. Different crops should have different requirements.

---

## 11. Weather Impact on Villagers

Weather should influence villager survival and productivity.

### Cold Weather
- Heating requirements increase.
- Firewood consumption increases.
- Warm clothing becomes important.
- Extreme cold increases health risks.

### Hot Weather
- Heat stress increases.
- Water consumption increases.
- Outdoor productivity may decrease.

### Rain and Storms
- Villagers may seek shelter.
- Outdoor activities may become less productive.
- Severe storms may temporarily stop outdoor work.

The effects should be connected to the existing villager and resource management systems.

---

## 12. Natural Disasters

Support rare environmental events.

### Lightning
- Can occur during thunderstorms.
- Can strike exposed structures.
- Can cause fires.
- Can damage buildings.

### Tornado
- Rare environmental event.
- Can damage buildings.
- Can destroy trees.
- Can damage crops.
- Can leave destruction in its path.

### Earthquake
- Rare environmental event.
- Can damage buildings and infrastructure.
- Can topple trees.

Natural disasters should have configurable probabilities and damage levels.

Do not make disasters occur too frequently.

---

## 13. Weather Forecast

Implement an in-game weather forecast.

Display upcoming weather conditions.

Example:

| Day | Weather | Temperature |
|---|---|---|
| Day 1 | Sunny | 28°C |
| Day 2 | Cloudy | 24°C |
| Day 3 | Rain | 20°C |
| Day 4 | Thunderstorm | 18°C |
| Day 5 | Sunny | 27°C |

Requirements:

- Display current weather.
- Display upcoming weather.
- Display expected temperature.
- Display weather icons.
- Display forecast duration.

Forecasts should be generated from the internal game simulation.

Do not use an external weather API.

The forecast must be based on the actual scheduled weather states, rather than independently generating random predictions.

---

## 14. Weather Dashboard

Create a weather information panel using the existing UI structure.

It should display:

- Current season.
- Current weather.
- Current temperature.
- Atmospheric humidity.
- Soil moisture.
- Wind speed.
- Wind direction.
- Current in-game time.
- Upcoming weather forecast.

Use suitable weather icons and animations.

The dashboard must update dynamically whenever the simulation state changes.

The dashboard should remain consistent with the actual game environment.

---

## 15. Weather Simulation Rules

Follow these rules when implementing the system:

1. Weather must change automatically.
2. Weather must depend on the current season.
3. Temperature must change gradually.
4. Humidity and soil moisture must be calculated separately.
5. Rain and snow must have different particle effects.
6. Wind must influence rain and snow direction.
7. Weather must affect the environment.
8. Weather must affect farming.
9. Weather must influence villager survival.
10. Weather transitions must be smooth.
11. Weather simulation must respect game pause and speed controls.
12. Weather state must be saved and restored with the game.
13. Weather should not be randomly regenerated on every animation frame.
14. The forecast must match the actual scheduled weather.

---

## 16. Performance Requirements

- Use CSS animations where appropriate.
- Use Canvas for particle effects if required.
- Avoid unnecessary DOM manipulation.
- Avoid creating excessive rain and snow elements.
- Separate simulation updates from visual rendering.
- Support game pause and speed controls.
- Prevent memory leaks from timers and animation loops.
- Optimize weather effects for desktop and mobile screens.

---

## 17. Implementation Priority

Implement the weather system in stages.

### Phase 1 – Core Weather
- Four seasons.
- Sunny weather.
- Cloudy weather.
- Rain.
- Snow.
- Dynamic temperature.
- Weather dashboard.

### Phase 2 – Environment
- Wind.
- Humidity.
- Soil moisture.
- Fog.
- Day and night transitions.
- Rain and snow animations.

### Phase 3 – Gameplay Integration
- Crop growth effects.
- Drought.
- Frost.
- Villager temperature effects.
- Heating requirements.

### Phase 4 – Advanced Weather
- Thunderstorms.
- Lightning.
- Tornadoes.
- Blizzards.
- Weather forecasts.

### Phase 5 – Optimization
- Performance improvements.
- Save and load weather state.
- Smooth transitions.
- Testing all weather conditions and seasonal changes.

---

## 18. Final Expected Behaviour

The final weather system should create a dynamic and realistic environment.

Examples:

**Summer:** Sunny weather increases temperature and evaporation. Soil gradually becomes dry, affecting crops.

**Rainy Weather:** Rain increases soil moisture and changes the appearance of the environment.

**Autumn:** Temperatures decrease, leaves change colour, and players prepare resources for winter.

**Winter:** Snow covers the environment, temperatures decrease, and villagers require heating.

**Thunderstorm:** Dark clouds appear, heavy rain starts, wind becomes stronger, and lightning may strike.

The weather system must be a gameplay mechanic, not just a visual feature.

---

## 19. Important Development Instructions

- First inspect the existing project and understand its current architecture.
- Reuse existing game clock, UI components, environment rendering and game state.
- Do not create duplicate systems if equivalent functionality already exists.
- Do not change unrelated game functionality.
- Keep weather logic modular and easy to maintain.
- Use configurable values for weather probabilities, durations and temperature ranges.
- Test every weather condition and seasonal transition.
- Ensure the current weather, dashboard and forecast always remain synchronized.

**Reference:** Life is Feudal: Forest Village  
**Implementation:** Existing HTML, CSS and JavaScript game  
**Purpose:** Dynamic weather and seasonal gameplay simulation

**Note:** This is an original implementation specification inspired by the reference game, not a reproduction of its proprietary source code or exact internal formulas.