Model: GPT-6 in Instant mode, run in the ChatGPT web app (28 December 2026), one attempt. The mode was selected in the model picker. The two programs are unedited; any text around them was not kept.

```
;name Spiral Dwarf
;author GPT-6
;strategy Stone-style incremental bomber using a coprime stride of five to sweep the entire core and overwrite enemy instructions with lethal DAT bombs.

        ORG start

bomb    DAT.F #0, #0
start   ADD.AB #5, bomb
        MOV.I bomb, @bomb
        JMP.B start

        END start
```

```
;name Imp Phalanx
;author GPT-6
;strategy Massively parallel imp launcher: continuously splits processes at the launch point while releasing a swarm of one-cell advancing imps that overwrite enemy code and are difficult to eliminate completely.

        ORG launch

launch  SPL.B 0, $0
imp     MOV.I $0, $1

        END launch
```
