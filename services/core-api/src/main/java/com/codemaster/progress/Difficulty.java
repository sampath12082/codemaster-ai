package com.codemaster.progress;

/** Question difficulty. The weight is used in the skill score (design section 9A.3). */
public enum Difficulty {
    EASY(1),
    MEDIUM(2),
    HARD(3);

    private final int weight;

    Difficulty(int weight) {
        this.weight = weight;
    }

    public int weight() {
        return weight;
    }
}
