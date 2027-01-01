;name Night Watch
;author GPT-6
;strategy Scan paired locations, carpet the enemy with SPL bombs, then sweep the core with DAT bombs.
        ORG start
gate    DAT.F $8, $12
kill    DAT.F #1, #7
stun    SPL.B #1, $7
clear   MOV.I *gate, >gate
        MOV.I *gate, >gate
        DJN.F $clear, <gate-8
        JMP.B $clear, $0
stride  DAT.F #24, #24
start   ADD.F $stride, $gate
        SNE.I *gate, @gate
        DJN.B $start, #127
        SLT.AB #20, $gate
        JMP.B $start, $0
        MOV.A #2, $gate
        SUB.AB #14, $gate
        JMP.B $stun, $0
        END start
