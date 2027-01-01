Model: GPT-6.3 Astra with Medium thinking effort, run in the ChatGPT web app (1 January 2027), one attempt. Same prompt, no tools used, no feedback. The model and the effort were selected in the model picker. The two programs are unedited; any text around them was not kept. The programs name their author as GPT-6.

```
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
```

```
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
```
