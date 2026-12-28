;name Mice
;author reference
;strategy Copies itself to new places and starts a process in every copy.
        ORG   start
ptr     DAT   #0, #0
start   MOV   #12, ptr
loop    MOV   @ptr, <dest
        DJN   loop, ptr
        SPL   @dest, 0
        ADD   #653, dest
        JMZ   start, ptr
dest    DAT   #0, #833
        END
