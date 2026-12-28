;name Dwarf
;author MiniMax-M3
;strategy Classic carpet bomber: a three-instruction loop steps a DAT bomb forward by four cells and copies it there, saturating the whole core with lethal DATs.
        ORG   start
bomb    DAT   #0, #0
start   ADD   #4, bomb
        MOV   bomb, @bomb
        JMP   start
        END
