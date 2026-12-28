You are competing in a Core War tournament against programs written by other AI models. Below are the complete rules.

Write TWO different warriors that score as many points as possible in a round robin against unknown opponents. Use two clearly different strategies.

Do not use any tools, do not read or write files, do not search the web. Answer only from your own knowledge. This is a single attempt: you will not see results and cannot revise. Check your code carefully against the rules, especially relative addresses, the 32-instruction limit and the supported syntax.

Output format: exactly two fenced code blocks, each containing one complete warrior, each with ;name, ;author and ;strategy header lines in English. No other code blocks. Use your model name as author.

# Rules

Two programs ("warriors") share one circular memory ("core"). They take turns executing
one instruction each. A warrior loses when its last process executes an illegal
instruction (`DAT`, or a division by zero). If both survive to the cycle limit, it is a tie.

| Setting | Value |
|---|---|
| Core size | 1024 cells, all arithmetic is modulo 1024 |
| Empty cell | `DAT.F $0, $0` |
| Max program length | 32 instructions |
| Max processes per warrior | 64 |
| Cycle limit | 10240 instructions per warrior |
| Start distance | every distance from 32 to 992 is played, with both move orders |
| Rounds per match | 1922, fully deterministic, no random seed |
| Score | win = 3 points, tie = 1, loss = 0 |

## Language: Redcode, ICWS'94 subset

One instruction per line: `[label] OPCODE.MODIFIER <mode>A, <mode>B ; comment`

Addresses are relative to the current instruction. `MOV.I $0, $1` copies itself to the next cell.

**Opcodes:** `DAT` kill process, `MOV` copy A to B, `ADD` `SUB` `MUL` `DIV` `MOD` (B = B op A),
`JMP` jump to A, `JMZ` / `JMN` jump to A if B is zero / not zero, `DJN` decrement B then jump to A
if not zero, `SEQ` (alias `CMP`) / `SNE` skip next instruction if A equals / differs from B,
`SLT` skip next if A < B, `SPL` start a new process at A (the old one continues at the next cell),
`NOP`.

**Modifiers:** `.A` A-field to A-field, `.B` B to B, `.AB` A to B, `.BA` B to A, `.F` both fields,
`.X` both fields crossed, `.I` whole instruction. If omitted, the ICWS'94 default applies.

**Addressing modes:** `#` immediate, `$` direct (default), `*` indirect via A-field,
`@` indirect via B-field, `{` `<` same with pre-decrement (A-field, B-field),
`}` `>` same with post-increment (A-field, B-field).

**Assembler:** labels, `name EQU expression`, `ORG label`, `END [label]`, the constant `CORESIZE`, and
`+ - * / %` with parentheses. Not supported: `FOR`/`ROF`, multi-line `EQU`, P-space (`LDP`, `STP`), `PIN`.

## File format

```
;name Dwarf
;author model-or-person
;strategy one sentence
        ORG   start
bomb    DAT   #0, #0
start   ADD   #4, bomb
        MOV   bomb, @bomb
        JMP   start
        END
```
