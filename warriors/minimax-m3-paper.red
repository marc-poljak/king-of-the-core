;name Paper
;author MiniMax-M3
;strategy Replicator: copies its 23-word block forward every generation, spawns a child that lays a 10-cell DAT wall in the gap the copies leave, then migrates into the fresh copy to keep replicating.
        ORG   start
dst     DAT   #0, #0
bomb    DAT   #0, #0
src     DAT   #0, #0
cnt     DAT   #0, #23
start   MOV.AB #1022, src
        MOV.AB #0, dst
        MOV.AB #23, cnt
        ADD.F #34, dst
cp1     MOV.I }src, }dst
        DJN   cp1, cnt
        SPL   $2
        JMP   $27
b01     MOV.I bomb, $11
b02     MOV.I bomb, $11
b03     MOV.I bomb, $11
b04     MOV.I bomb, $11
b05     MOV.I bomb, $11
b06     MOV.I bomb, $11
b07     MOV.I bomb, $11
b08     MOV.I bomb, $11
b09     MOV.I bomb, $11
b10     MOV.I bomb, $11
kill    DAT   #0, #0
        END
