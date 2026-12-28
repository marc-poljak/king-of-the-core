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
