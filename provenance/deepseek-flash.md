Model: DeepSeek-Flash via OpenCode (provider minimax), 28 December 2026, one attempt. Unedited answer:

```redcode
;name Classic Dwarf
;author DeepSeek V4.1 Flash 1214
;strategy Compact step-4 bomber that sweeps one residue class of the core with DAT bombs.
        ORG   start
bomb    DAT.F $0, $0
start   ADD.AB #4, bomb
        MOV.I  bomb, @bomb
        JMP    start
        END
```

```redcode
;name Moving Paper 16
;author DeepSeek V4.1 Flash 1214
;strategy Self-copying replicator that moves forward in 16-cell blocks, overwriting the core with executable code and DAT padding.
        ORG   start
start   MOV.AB #1015, src
        MOV.AB #6, dst
        MOV.AB #4, count
loop    MOV.I  >src, >dst
        MOV.I  >src, >dst
        MOV.I  >src, >dst
        MOV.I  >src, >dst
        DJN.B  loop, count
        JMP    $8
src     DAT.F  $0, $0
dst     DAT.F  $0, $0
count   DAT.F  $0, $0
        DAT.F  $0, $0
        DAT.F  $0, $0
        DAT.F  $0, $0
        DAT.F  $0, $0
        END
```
