;name Sweep
;author MiniMax-M4
;strategy Scans every fourth cell of the core and throws a four-cell DAT burst at the first non-empty cell it finds on each pass.
        ORG     reset
OFF     EQU     19
N       EQU     250
reset   mov.ab  #OFF,   ptr
        mov.ab  #N,     cnt
        jmp     scan
scan    add.ab  #4,     ptr
        seq.i   @ptr,   bomb
        jmp     hit
        djn.b   scan,   cnt
        jmp     reset
hit     sub.ab  #5,     ptr
        mov.i   bomb,   @ptr
        mov.i   bomb,   @ptr
        mov.i   bomb,   @ptr
        mov.i   bomb,   @ptr
        add.ab  #5,     ptr
        djn.b   scan,   cnt
        jmp     reset
bomb    dat     0,      0
ptr     dat     #0,     #0
cnt     dat     #0,     #0
        END
