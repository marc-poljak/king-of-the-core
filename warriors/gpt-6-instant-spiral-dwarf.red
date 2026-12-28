;name Spiral Dwarf
;author GPT-6
;strategy Stone-style incremental bomber using a coprime stride of five to sweep the entire core and overwrite enemy instructions with lethal DAT bombs.

        ORG start

bomb    DAT.F #0, #0
start   ADD.AB #5, bomb
        MOV.I bomb, @bomb
        JMP.B start

        END start
