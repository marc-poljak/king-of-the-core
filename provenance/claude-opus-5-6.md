Model: claude-opus-5-6, run as a Claude Code subagent (28 December 2026), one attempt.
The two programs below are the unedited answer.

```
;name Glass Sweep
;author Claude Opus 5.6
;strategy One-shot 0.67c scanner that starts an SPL carpet just before the first hit, then wipes the core repeatedly with DATs.
        ORG   scan
p       DAT.F $28, $20            ; scan pointers, later the clear pointer
cl      MOV.I *p, >p              ; A-field of p selects the current bomb
        MOV.I *p, >p
        JMP   cl, <p-5            ; loop and keep an imp gate below p
sb      SPL   #db-p, $scan-p      ; pass 1 bomb, on wrap it selects db
db      DAT.F #db-p, #scan-p      ; pass 2+ bomb, on wrap it selects itself
scan    ADD.F step, p
        SNE.I *p, @p              ; compare two cells that are 8 apart
        JMP   scan
        SUB.AB #7, p              ; start slightly before the hit
        MOV.A #sb-p, p            ; select the SPL bomb
        JMP   cl
step    DAT.F #16, #16
        END
```

```
;name Paper Lantern
;author Claude Opus 5.6
;strategy Eight-process silk replicator that spreads three copies per pass and drops DAT bombs between them.
        ORG   start
start   SPL   $1, $0              ; build 8 parallel processes
        SPL   $1, $0
        SPL   $1, $0
s1      SPL   @0, $387            ; start the full copy, then write it
        MOV.I }s1, >s1
s2      SPL   @0, $817            ; start the short copy, then write it
        MOV.I }s2, >s2
        MOV.I bm, >bm             ; 8 consecutive bombs per pass
        MOV.I {s2, <s3            ; third copy, written backwards
s3      JMP   @s3, $159           ; move into the third copy
bm      DAT.F <5, <257
        END
```
