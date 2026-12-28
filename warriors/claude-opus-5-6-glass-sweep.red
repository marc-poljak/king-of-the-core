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
