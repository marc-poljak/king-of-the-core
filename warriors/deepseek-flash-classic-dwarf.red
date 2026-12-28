;name Classic Dwarf
;author DeepSeek V4.1 Flash 1214
;strategy Compact step-4 bomber that sweeps one residue class of the core with DAT bombs.
        ORG   start
bomb    DAT.F $0, $0
start   ADD.AB #4, bomb
        MOV.I  bomb, @bomb
        JMP    start
        END
