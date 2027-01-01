;name Wildfire
;author GPT-6
;strategy Multiply into eight-process colonies that replicate in two directions and scatter three streams of lethal bombs.
        ORG start
start   SPL.B $1, $0
        SPL.B $1, $0
        SPL.B $1, $0
silk    SPL.B @0, $137
        MOV.I }silk, >silk
        MOV.I $bomb, }bomb
        MOV.I $bomb, >bomb
        MOV.I $bomb, <67
        MOV.I {silk, <hop
hop     JMP.B @0, $375
bomb    DAT.F $-33, $303
        END start
