# Right-linear CFGs built from each `(a|b)*abb` machine

Each grammar is built directly from the machine's transition table, then parsed back into finite machines.

## epsilon-NFA

Productions: 18

```text
Q0 -> Q10
Q0 -> Q8
Q1 -> 
Q10 -> Q12
Q10 -> Q2
Q11 -> Q10
Q11 -> Q8
Q12 -> a Q13
Q13 -> Q11
Q2 -> b Q3
Q3 -> Q11
Q4 -> Q5
Q5 -> b Q1
Q6 -> Q7
Q7 -> b Q4
Q8 -> Q9
Q9 -> a Q6
S -> Q0
```

## NFA (epsilon removed)

Productions: 29

```text
Q0 -> a Q13
Q0 -> a Q6
Q0 -> b Q3
Q1 -> 
Q10 -> a Q13
Q10 -> b Q3
Q11 -> a Q13
Q11 -> a Q6
Q11 -> b Q3
Q12 -> a Q13
Q13 -> a Q13
Q13 -> a Q6
Q13 -> b Q3
Q2 -> b Q3
Q3 -> a Q13
Q3 -> a Q6
Q3 -> b Q3
Q4 -> b Q1
Q5 -> b Q1
Q6 -> b Q4
Q7 -> b Q4
Q8 -> a Q6
Q9 -> a Q6
S -> Q0
S -> Q10
S -> Q12
S -> Q2
S -> Q8
S -> Q9
```

## DFA

Productions: 12

```text
Q0 -> a Q3
Q0 -> b Q2
Q1 -> a Q3
Q1 -> b Q4
Q2 -> a Q3
Q2 -> b Q2
Q3 -> a Q3
Q3 -> b Q1
Q4 -> 
Q4 -> a Q3
Q4 -> b Q2
S -> Q0
```

## Mealy FST input language

Productions: 22

```text
Q0 -> a Q6
Q0 -> b Q4
Q1 -> a Q6
Q1 -> b Q4
Q2 -> a Q6
Q2 -> b Q9
Q3 -> a Q6
Q3 -> b Q9
Q4 -> a Q6
Q4 -> b Q4
Q5 -> a Q6
Q5 -> b Q4
Q6 -> a Q6
Q6 -> b Q2
Q7 -> a Q6
Q7 -> b Q2
Q8 -> a Q6
Q8 -> b Q4
Q9 -> 
Q9 -> a Q6
Q9 -> b Q4
S -> Q0
```

## Moore FST input language

Productions: 13

```text
Q0 -> a Q3
Q0 -> b Q2
Q1 -> a Q3
Q1 -> b Q4
Q2 -> a Q3
Q2 -> b Q2
Q3 -> a Q3
Q3 -> b Q1
Q4 -> 
Q4 -> a Q3
Q4 -> b Q2
Q5 -> Q0
S -> Q5
```
