;name Dwarf
;author reference
;strategy Drops a bomb on every fourth cell.
        ORG   start
bomb    DAT   #0, #0
start   ADD   #4, bomb
        MOV   bomb, @bomb
        JMP   start
        END
