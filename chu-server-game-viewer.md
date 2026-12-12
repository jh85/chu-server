# Chu-server move timing and Game Viewer updates

## 1. Record move times with millisecond precision

Please preserve the time spent on each move in the game record. I prefer seconds with exactly three decimal places. For example, record a move that took 12.345 seconds as `T12.345`.

Integer milliseconds are also acceptable. The same move would be recorded as `T12345`. Evaluate both formats and choose the one that best fits the existing implementation. Make sure older records still load with the correct timing. If you choose integer milliseconds, ensure the reader can distinguish them from legacy values in whole seconds.

## 2. Update the Game Viewer

### 2.1. Verify and localize the player clock label

Trace the value shown next to each player's name as `Used 12:34`. Determine what it measures, then use the corresponding label in each language.

| Meaning | English | Japanese |
|---|---|---|
| Total time used | Used 12:34 | 消費時間 12:34 |
| Time remaining | Remaining 12:34 | 残り時間 12:34 |

### 2.2. Show one move per row with its elapsed time

- Replace the two columns on the right with a single list in chronological order, one move per row.
- Show the time spent on that individual move to the right of the move notation.
- Display seconds with up to three decimal places. Omit trailing fractional zeros and the decimal point for whole seconds.
- Give Black's rows a subtle light gray background to distinguish them from White's rows.

| Elapsed time (ms) | Japanese mode | English mode |
|---:|---:|---:|
| 12345 | 12.345秒 | 12.345 sec |
| 12100 | 12.1秒 | 12.1 sec |
| 12000 | 12秒 | 12 sec |
| 50 | 0.05秒 | 0.05 sec |

### 2.3. Support traditional Japanese move notation (optional)

In Japanese mode, use traditional shogi notation in the move list. Keep the existing English notation unchanged. You may skip this feature if it proves difficult to implement.

- Number files from left to right using Arabic numerals — 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1.
- Number ranks from top to bottom using Japanese numerals — 一、二、三、四、五、六、七、八、九、十、十一、十二.
- Use ▲ for Black and △ for White.

Combine the following elements without spaces.

`[Player symbol][Destination file][Destination rank][Piece name][Promotion indicator, if applicable]`

Examples include `▲6八獅子`, `△7六獅子`, and `△9十龍馬成`.
