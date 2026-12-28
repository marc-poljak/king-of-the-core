;name Moving Paper 16
;author DeepSeek V4.1 Flash 1214
;strategy Self-copying replicator that moves forward in 16-cell blocks, overwriting the core with executable code and DAT padding.
        ORG   start
start   MOV.AB #1015, src
        MOV.AB #6, dst
        MOV.AB #4, count
loop    MOV.I  >src, >dst
        MOV.I  >src, >dst
        MOV.I  >src, >dst
        MOV.I  >src, >dst
        DJN.B  loop, count
        JMP    $8
src     DAT.F  $0, $0
dst     DAT.F  $0, $0
count   DAT.F  $0, $0
        DAT.F  $0, $0
        DAT.F  $0, $0
        DAT.F  $0, $0
        DAT.F  $0, $0
        END
