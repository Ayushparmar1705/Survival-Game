# Camera Movement System

## 1. Overview

The Camera Movement System provides a strategic bird's-eye camera experience inspired by **Life is Feudal: Forest Village**.

The camera allows players to explore the game world, observe different locations, zoom in for detailed views, and zoom out to understand the overall environment.

The camera moves independently of all characters, buildings, and other game objects.

The primary objective is to create smooth, responsive, and intuitive camera controls that provide a comfortable exploration experience.

## 2. Core Features

The camera system should support the following features:

- Keyboard-based camera movement.
- Mouse-based camera movement.
- Screen-edge scrolling.
- Mouse-wheel zoom in and zoom out.
- Smooth camera transitions.
- Camera rotation.
- Camera movement boundaries.
- Adjustable camera movement speed.
- Adjustable zoom limits.
- Zoom focused on mouse cursor position.
- Camera acceleration and deceleration.
- Responsive camera behaviour.
- Prevention of unwanted camera movement outside the game world.

## 3. Camera Movement Controls

### 3.1 Keyboard Controls

The player can move the camera using keyboard keys.

| Key | Action |
|---|---|
| W | Move camera forward |
| S | Move camera backward |
| A | Move camera left |
| D | Move camera right |
| Arrow Up | Move camera forward |
| Arrow Down | Move camera backward |
| Arrow Left | Move camera left |
| Arrow Right | Move camera right |
| Q | Rotate camera left |
| E | Rotate camera right |

Requirements:

- Camera movement should be continuous while a movement key is pressed.
- Multiple keys should work simultaneously.
- Diagonal movement should be normalized to prevent faster diagonal movement.
- Movement should remain smooth at different frame rates.
- Camera movement should stop when the corresponding keys are released.

### 3.2 Mouse Edge Scrolling

The camera should automatically move when the mouse cursor reaches the edges of the game viewport.

| Mouse Position | Camera Behaviour |
|---|---|
| Top edge | Move forward |
| Bottom edge | Move backward |
| Left edge | Move left |
| Right edge | Move right |
| Top-left corner | Move diagonally forward-left |
| Top-right corner | Move diagonally forward-right |
| Bottom-left corner | Move diagonally backward-left |
| Bottom-right corner | Move diagonally backward-right |

Requirements:

- Edge scrolling should work only inside the game viewport.
- The scrolling area should be configurable.
- Movement speed should increase as the cursor approaches the screen boundary.
- Diagonal scrolling should be normalized.
- Edge scrolling should stop when the cursor leaves the game viewport.
- Edge scrolling should be configurable through game settings.

### 3.3 Mouse Drag Movement

The player should be able to move the camera by dragging the mouse.

Controls:

- Press and hold the middle mouse button.
- Move the mouse in the desired direction.
- The camera should move according to the drag distance.
- Release the mouse button to stop dragging.

Requirements:

- Camera movement should feel responsive.
- Dragging should not interfere with other game interactions.
- The cursor should provide visual feedback when dragging.

## 4. Camera Zoom System

The camera should support smooth zooming using the mouse wheel.

### Zoom Controls

| Input | Behaviour |
|---|---|
| Mouse wheel up | Zoom in |
| Mouse wheel down | Zoom out |

### Zoom Requirements

- Zoom transitions should be smooth.
- Zoom should have minimum and maximum limits.
- Zoom speed should be configurable.
- Zoom should not cause sudden camera jumps.
- The camera should maintain a consistent viewing angle.
- Zoom should optionally focus on the mouse cursor position.
- Zoom should not move the camera outside the world boundaries.

### Suggested Configuration

| Setting | Initial Value |
|---|---|
| Minimum zoom | 0.5x |
| Default zoom | 1.0x |
| Maximum zoom | 3.0x |
| Zoom sensitivity | 0.1 |
| Zoom transition | Smooth |

These are initial development values and can be adjusted during testing.

## 5. Camera Rotation System

The camera should support rotation around the game world.

Controls:

- Q: Rotate camera counterclockwise.
- E: Rotate camera clockwise.

Requirements:

- Rotation should happen smoothly.
- Rotation speed should be configurable.
- Rotation should not affect the position of game objects.
- The camera should maintain its viewing angle during rotation.
- Camera movement directions should update according to the current rotation.
- Rotation should not cause unexpected camera jumps.

For a 2D top-down or isometric implementation, rotation can be performed around the camera's viewing centre.

For a 3D implementation, rotation should be performed around the appropriate camera target or orbit pivot.

## 6. Camera Boundaries

The camera must remain within the defined game-world boundaries.

Requirements:

- Prevent movement beyond the left boundary.
- Prevent movement beyond the right boundary.
- Prevent movement beyond the top boundary.
- Prevent movement beyond the bottom boundary.
- Apply boundary checks after camera movement.
- Account for the visible camera area when calculating boundaries.
- Ensure zooming does not reveal areas outside the world.

The camera should never expose unwanted empty space beyond the playable environment.

## 7. Smooth Camera Movement

Camera movement should not feel instant or mechanical.

Implement smooth movement using:

- Acceleration.
- Deceleration.
- Interpolation.
- Delta-time-based movement.
- Smooth zoom transitions.

Requirements:

- Camera should accelerate when movement begins.
- Camera should decelerate when movement stops.
- Camera should not jitter during movement.
- Movement speed should remain consistent across different frame rates.
- Camera transitions should not interfere with keyboard or mouse input.

## 8. Camera Architecture

Organize the camera functionality into logical components.

### CameraController

Responsible for:

- Main camera state.
- Camera position.
- Camera movement.
- Camera rotation.
- Camera updates.
- Coordination with other camera components.

### KeyboardController

Responsible for:

- Detecting keyboard input.
- Tracking pressed keys.
- Handling simultaneous movement inputs.
- Handling rotation inputs.

### MouseController

Responsible for:

- Mouse position tracking.
- Mouse-wheel events.
- Mouse dragging.
- Mouse edge detection.

### ZoomController

Responsible for:

- Zoom in and zoom out.
- Zoom limits.
- Zoom sensitivity.
- Smooth zoom transitions.
- Cursor-focused zoom.

### CameraBounds

Responsible for:

- World boundary detection.
- Restricting camera movement.
- Validating camera position after zooming.
- Preventing unwanted empty-space visibility.

### CameraSettings

Responsible for:

- Movement speed.
- Acceleration.
- Deceleration.
- Zoom sensitivity.
- Minimum zoom.
- Maximum zoom.
- Rotation speed.
- Edge-scrolling sensitivity.

## 9. Camera Configuration

All camera settings should be configurable from a central configuration object.

Example:

```javascript
const cameraConfig = {
    movementSpeed: 500,
    acceleration: 8,
    deceleration: 10,

    zoom: {
        min: 0.5,
        max: 3.0,
        default: 1.0,
        sensitivity: 0.1
    },

    rotation: {
        enabled: true,
        speed: 1.5
    },

    edgeScrolling: {
        enabled: true,
        threshold: 20,
        speed: 400
    },

    mouseDrag: {
        enabled: true,
        button: "middle"
    },

    boundaries: {
        enabled: true
    }
};
```

These values are initial configuration suggestions and should be tuned according to the game engine and camera implementation.

## 10. Camera Update Loop

The camera system should update continuously through the main game loop.

The update process should follow this sequence:

1. Calculate frame delta time.
2. Read keyboard input.
3. Read mouse input.
4. Calculate edge-scrolling direction.
5. Calculate desired camera movement.
6. Apply acceleration and deceleration.
7. Update camera position.
8. Apply rotation.
9. Apply zoom.
10. Validate camera boundaries.
11. Render the updated game world.

Camera movement should be independent of character movement and character AI.

## 11. Performance Requirements

The camera system should be optimized for smooth gameplay.

Requirements:

- Use requestAnimationFrame for browser-based rendering.
- Avoid unnecessary event listeners.
- Avoid creating unnecessary objects during every frame.
- Use delta time for movement calculations.
- Avoid excessive DOM updates.
- Clean up keyboard and mouse event listeners when necessary.
- Avoid unnecessary camera recalculations.
- Maintain consistent camera movement during different frame rates.

## 12. Testing Requirements

Test the camera system using the following scenarios:

### Keyboard Testing

- Test all four directional keys.
- Test diagonal movement.
- Test simultaneous key presses.
- Test movement while rotating.
- Test releasing keys during movement.

### Mouse Testing

- Test edge scrolling on all four edges.
- Test all four screen corners.
- Test mouse dragging.
- Test zooming in and out.
- Test mouse movement outside the game viewport.

### Boundary Testing

- Move the camera towards every world boundary.
- Zoom in near the boundaries.
- Zoom out near the boundaries.
- Rotate the camera near the boundaries.
- Verify that the camera never reveals unwanted empty space.

### Performance Testing

- Test different frame rates.
- Test continuous camera movement.
- Test simultaneous keyboard and mouse input.
- Check for jitter, unexpected jumps, and input delays.

## 13. Acceptance Criteria

The camera movement system will be considered complete when:

- Keyboard movement works correctly.
- Mouse edge scrolling works correctly.
- Mouse dragging works correctly.
- Zoom in and zoom out work smoothly.
- Camera rotation works correctly.
- Camera boundaries are enforced.
- Camera movement is frame-rate independent.
- Multiple input methods work together.
- No unwanted camera jumps or jitter occur.
- Camera controls do not directly move game characters.

## 14. Final Objective

Create a smooth and professional strategic camera system inspired by Life is Feudal: Forest Village.

The camera should provide an immersive bird's-eye exploration experience with responsive keyboard controls, mouse interaction, smooth zooming, rotation, and reliable world boundaries.

The implementation should be modular, configurable, optimized, and compatible with the existing game architecture.

**Important:** This feature is exclusively for camera movement. Character movement, villager AI, pathfinding, and character animations are outside the scope of this implementation.