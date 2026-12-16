# Implement an Alternative Game Viewer for Chu-server

I would like to improve the visual appearance and viewing experience of the Game Viewer in Chu-server.

I am happy with the current viewer and would like to keep it available so that I can compare it with the new implementation and decide which one I prefer.

Please implement an alternative Game Viewer with a beautiful, realistic Japanese shogi board and pieces, smooth piece movement animations, and sound effects.

## 1. References

### (A) Current Game Viewer

<http://panda97.local:8080/game/floodgate-600-10F+nnue_w1024+dlchu_iter_0942+20261208030000>

This is the current implementation. Please preserve it as Viewer A.

### (B) Board and piece design

<https://shogizone.com/shogi/x/2026/12/17/shogizone+hayazashi-300-2F+nandesukakore-1T+p2shogi_v10+20261217011859.html>

I particularly like the visual appearance of the board and pieces on this website.

Please use this as the primary visual reference for the new viewer.

### (C) Piece movement animations and sound effects

<https://www.chess.com/play/computer>

I like how the pieces smoothly slide across the board and how sound effects accompany each move.

Please use this as a reference for the animation and sound experience.

Please visit these websites using a browser and examine their appearance and behavior before starting the implementation, if accessible.

## 2. Keep both viewers available

I would like to experiment with both viewers before deciding which one to use in the future.

Wherever the existing `View` link appears in the game listings, provide two links.

| Japanese | English | Description |
|---|---|---|
| 見るA | View A | Existing Game Viewer |
| 見るB | View B | New Game Viewer |

For example, the URLs could be structured as follows.

```text
/game/{game_id}
/game/{game_id}?viewer=b
```

Choose an implementation that fits the existing architecture.

### Requirements

- Preserve the current viewer's appearance and behavior.
- Keep all existing game URLs backward compatible.
- Allow both viewers to display exactly the same game.
- Make it easy to switch between viewers while retaining the current move number.
- Support both Japanese and English interfaces.

## 3. Board design

I would like Viewer B to have the appearance of a high-quality, traditional Japanese wooden shogi board, similar to reference (B).

Please pay particular attention to the following details.

- Natural, warm golden wooden color.
- Subtle and realistic wood grain.
- Thin, clearly visible dark grid lines.
- A slightly emphasized outer border.
- Natural-looking board proportions.
- Clean and readable board coordinates.
- Appropriate contrast between the board and pieces.
- Subtle depth and shading.

The board should look elegant, realistic, and comfortable to look at for extended periods.

Remember that Chu Shogi uses a **12 × 12 board**, so the design must be optimized for a larger number of squares and pieces than standard shogi.

## 4. Piece design

I would like the pieces to resemble real Japanese wooden shogi pieces, similar to reference (B).

Please consider the following visual characteristics.

- Traditional pentagonal shogi piece shapes.
- Light-colored wooden surfaces.
- Subtle wood grain.
- Fine dark outlines.
- Slightly beveled edges.
- Realistic but restrained shadows.
- A subtle three-dimensional appearance.
- Beautiful and easily recognizable Japanese Kanji.
- Black lettering for unpromoted pieces.
- Dark red lettering for promoted pieces.

The opponent's pieces must be rotated 180 degrees, including both the pentagonal shape and the Kanji.

Because Chu Shogi has many different piece types, readability is particularly important. Please ensure that all pieces can be easily distinguished, including those with complex Kanji.

Feel free to explore SVG, Canvas, CSS, or other suitable rendering technologies to achieve high visual quality.

Please create original visual assets or use appropriately licensed resources.

## 5. Smooth piece movement animations

I would like pieces to move smoothly across the board, similar to reference (C).

When advancing through a game, the moving piece should visibly slide from its original square to its destination square.

### Normal moves

- Smooth sliding movement.
- Natural acceleration and deceleration.
- A suggested animation duration of approximately 150 to 250 milliseconds.
- The moving piece should appear above other pieces during the animation.
- The piece's shadow should move naturally with it.

### Captures

- The moving piece should slide toward the destination.
- The captured piece should disappear at the appropriate moment.
- A subtle capture animation may be added if it improves the experience.

### Promotions

- The piece should move to its destination and then change to its promoted appearance.
- A subtle promotion transition would be welcome.

### Chu Shogi specific moves

Please carefully handle the following special movement mechanics of Chu Shogi.

- Lion double moves.
- Double captures.
- Capture and return moves (igui).
- Jumping moves.
- Special moves by the Horned Falcon and Soaring Eagle.

For a two-step move, the animation should follow the actual intermediate square recorded in the game, with captures occurring at the correct points along the path.

A move that returns to its original square should still be visibly animated so that the viewer can understand what happened.

Use the existing move representation and game rules as the authoritative source.

## 6. Sound effects

Please add high-quality sound effects inspired by the viewing experience of reference (C).

Ideally, the sound should resemble a real wooden shogi piece being placed on a wooden shogi board.

I would like to distinguish at least the following events.

| Event | Suggested sound |
|---|---|
| Normal move | Short, pleasant wooden click |
| Capture | Slightly stronger wooden click |
| Double capture | Two appropriately timed capture sounds |
| Promotion | Subtle, distinctive sound |

### Additional requirements

- Synchronize sound effects with piece movement.
- Avoid excessively loud or distracting sounds.
- Provide a sound ON/OFF button.
- Remember the user's sound preference using localStorage.
- Respect browser audio playback restrictions.
- Use original or appropriately licensed sound assets.

## 7. Animation and playback behavior

Animations should work naturally during all of the following actions.

- Moving forward one move.
- Moving backward one move.
- Automatic game replay.
- Watching a live game as new moves arrive.

When jumping directly to a distant move, the viewer should immediately display the requested position without replaying every intermediate move or producing a series of sounds.

Rapidly pressing navigation buttons must not cause animation backlogs, duplicated pieces, incorrect board positions, or overlapping sound effects.

Please also provide an option to disable animations independently of sound effects.

## 8. Preserve existing functionality

Viewer B should retain the existing viewer's functionality, including all currently supported features such as the following.

- Game navigation.
- Move history.
- Automatic replay.
- Live game updates.
- Player information.
- Thinking time and total time used.
- Board orientation.
- Last move highlighting.
- Piece selection and legal move hints.
- Capture indicators.
- Game termination information.
- Japanese and English localization.

I particularly like the existing move hints. Please preserve their functionality and adapt their appearance to the new wooden board design.

Please maintain the existing overall website theme wherever possible.

## 9. Implementation considerations

Please inspect the existing architecture before deciding how to implement Viewer B.

Ideally, both viewers should share the same underlying game data, move processing, game state management, and playback logic.

The primary differences should be in the following areas.

- Board rendering.
- Piece rendering.
- Visual effects.
- Movement animations.
- Sound effects.

Avoid unnecessary duplication of game logic.

Please ensure that the new implementation does not introduce any regressions or unnecessary performance overhead in Viewer A.

## 10. Testing and verification

After implementation, please test both viewers in a browser using actual Chu Shogi game records.

In particular, verify the following cases.

- Initial positions with all 92 pieces.
- Complex middlegame positions.
- Endgame positions.
- Promoted pieces.
- Normal captures.
- Lion double captures and capture-and-return moves.
- Forward and backward navigation.
- Rapid navigation.
- Automatic replay.
- Live game updates, where available.
- Sound and animation settings.
- Different browser window sizes.

Please take screenshots of Viewer A and Viewer B at identical game positions so that I can easily compare their visual appearance.

If possible, also provide a short screen recording demonstrating the movement animations and sound effects.

## 11. Overall design philosophy

My goal is to make watching a Chu Shogi game a visually enjoyable and satisfying experience.

I would like Viewer B to combine the following qualities.

- The beauty of a traditional Japanese wooden shogi board and pieces, as seen in reference (B).
- The smoothness and responsiveness of piece movement and sound effects, as seen in reference (C).
- The existing functionality and usability of Chu-server.

Please use your own design judgment and creativity to achieve the best possible result.

**Visual quality is a major priority for this task.** Please review the rendered result in a browser, critically evaluate its appearance, and iterate on the design until you are satisfied with its quality.

Please proceed with the implementation and testing.
