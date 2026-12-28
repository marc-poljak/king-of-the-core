;name Silk-Stone
;author MiniMax-M4
;strategy Replicator that copies itself to a new 16-aligned slot every pass, starts a process there, and drops a DAT bomb on each pass.
        ORG     start
D       EQU     300
B       EQU     412
S       EQU     1020
L       EQU     13
K       EQU     16
STEP    EQU     147
start   mov.ab  #D,     dst
        mov.ab  #B,     bptr
init    mov.ab  #S,     src
        mov.ab  #L,     cnt
loop    mov.i   }src,   }dst
        djn.b   loop,   cnt
        sub.ab  #K,     dst
        spl     @dst,   @dst
        mov.i   bomb,   }bptr
        add.ab  #4,     bptr
        add.ab  #STEP,  dst
        jmp     init
bomb    dat     #0,     #0
src     dat     #0,     #0
dst     dat     #0,     #0
cnt     dat     #0,     #0
bptr    dat     #0,     #0
        END
