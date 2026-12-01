// Hand-written member tables for common JDK types. Only the most used members are listed. These are static
// data: nothing here comes from the question, its solutions or its tests.

export interface Member {
  name: string;
  sig: string; // parameter list as written in the JDK docs, e.g. "charAt(int index)"
  returns: string;
}

const m = (name: string, sig: string, returns: string): Member => ({ name, sig, returns });

export const STRING: Member[] = [
  m('length', 'length()', 'int'),
  m('charAt', 'charAt(int index)', 'char'),
  m('substring', 'substring(int beginIndex)', 'String'),
  m('substring', 'substring(int beginIndex, int endIndex)', 'String'),
  m('indexOf', 'indexOf(String str)', 'int'),
  m('lastIndexOf', 'lastIndexOf(String str)', 'int'),
  m('contains', 'contains(CharSequence s)', 'boolean'),
  m('startsWith', 'startsWith(String prefix)', 'boolean'),
  m('endsWith', 'endsWith(String suffix)', 'boolean'),
  m('equals', 'equals(Object o)', 'boolean'),
  m('equalsIgnoreCase', 'equalsIgnoreCase(String s)', 'boolean'),
  m('compareTo', 'compareTo(String s)', 'int'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('isBlank', 'isBlank()', 'boolean'),
  m('toUpperCase', 'toUpperCase()', 'String'),
  m('toLowerCase', 'toLowerCase()', 'String'),
  m('trim', 'trim()', 'String'),
  m('strip', 'strip()', 'String'),
  m('split', 'split(String regex)', 'String[]'),
  m('replace', 'replace(CharSequence target, CharSequence replacement)', 'String'),
  m('toCharArray', 'toCharArray()', 'char[]'),
  m('chars', 'chars()', 'IntStream'),
  m('repeat', 'repeat(int count)', 'String'),
  m('valueOf', 'valueOf(Object obj)', 'String'),
  m('hashCode', 'hashCode()', 'int'),
];

export const STRING_BUILDER: Member[] = [
  m('append', 'append(Object obj)', 'StringBuilder'),
  m('insert', 'insert(int offset, Object obj)', 'StringBuilder'),
  m('reverse', 'reverse()', 'StringBuilder'),
  m('deleteCharAt', 'deleteCharAt(int index)', 'StringBuilder'),
  m('delete', 'delete(int start, int end)', 'StringBuilder'),
  m('setCharAt', 'setCharAt(int index, char ch)', 'void'),
  m('setLength', 'setLength(int newLength)', 'void'),
  m('charAt', 'charAt(int index)', 'char'),
  m('length', 'length()', 'int'),
  m('indexOf', 'indexOf(String str)', 'int'),
  m('toString', 'toString()', 'String'),
];

export const LIST: Member[] = [
  m('add', 'add(E e)', 'boolean'),
  m('addAll', 'addAll(Collection c)', 'boolean'),
  m('get', 'get(int index)', 'E'),
  m('set', 'set(int index, E e)', 'E'),
  m('remove', 'remove(int index)', 'E'),
  m('size', 'size()', 'int'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('contains', 'contains(Object o)', 'boolean'),
  m('indexOf', 'indexOf(Object o)', 'int'),
  m('clear', 'clear()', 'void'),
  m('sort', 'sort(Comparator c)', 'void'),
  m('subList', 'subList(int from, int to)', 'List<E>'),
  m('forEach', 'forEach(Consumer action)', 'void'),
  m('stream', 'stream()', 'Stream<E>'),
  m('iterator', 'iterator()', 'Iterator<E>'),
];

export const MAP: Member[] = [
  m('put', 'put(K key, V value)', 'V'),
  m('get', 'get(Object key)', 'V'),
  m('getOrDefault', 'getOrDefault(Object key, V defaultValue)', 'V'),
  m('containsKey', 'containsKey(Object key)', 'boolean'),
  m('containsValue', 'containsValue(Object value)', 'boolean'),
  m('putIfAbsent', 'putIfAbsent(K key, V value)', 'V'),
  m('computeIfAbsent', 'computeIfAbsent(K key, Function mapping)', 'V'),
  m('merge', 'merge(K key, V value, BiFunction remap)', 'V'),
  m('remove', 'remove(Object key)', 'V'),
  m('keySet', 'keySet()', 'Set<K>'),
  m('values', 'values()', 'Collection<V>'),
  m('entrySet', 'entrySet()', 'Set<Map.Entry<K,V>>'),
  m('size', 'size()', 'int'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('forEach', 'forEach(BiConsumer action)', 'void'),
];

export const SET: Member[] = [
  m('add', 'add(E e)', 'boolean'),
  m('remove', 'remove(Object o)', 'boolean'),
  m('contains', 'contains(Object o)', 'boolean'),
  m('size', 'size()', 'int'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('clear', 'clear()', 'void'),
  m('iterator', 'iterator()', 'Iterator<E>'),
  m('stream', 'stream()', 'Stream<E>'),
];

export const DEQUE: Member[] = [
  m('push', 'push(E e)', 'void'),
  m('pop', 'pop()', 'E'),
  m('peek', 'peek()', 'E'),
  m('offer', 'offer(E e)', 'boolean'),
  m('poll', 'poll()', 'E'),
  m('addFirst', 'addFirst(E e)', 'void'),
  m('addLast', 'addLast(E e)', 'void'),
  m('pollFirst', 'pollFirst()', 'E'),
  m('pollLast', 'pollLast()', 'E'),
  m('peekFirst', 'peekFirst()', 'E'),
  m('peekLast', 'peekLast()', 'E'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('size', 'size()', 'int'),
];

export const ARRAY: Member[] = [m('length', 'length', 'int (field)'), m('clone', 'clone()', 'T[]')];

export const STREAM: Member[] = [
  m('filter', 'filter(Predicate p)', 'Stream<T>'),
  m('map', 'map(Function f)', 'Stream<R>'),
  m('mapToInt', 'mapToInt(ToIntFunction f)', 'IntStream'),
  m('sorted', 'sorted()', 'Stream<T>'),
  m('distinct', 'distinct()', 'Stream<T>'),
  m('limit', 'limit(long maxSize)', 'Stream<T>'),
  m('forEach', 'forEach(Consumer action)', 'void'),
  m('collect', 'collect(Collector c)', 'R'),
  m('count', 'count()', 'long'),
  m('reduce', 'reduce(T identity, BinaryOperator op)', 'T'),
  m('anyMatch', 'anyMatch(Predicate p)', 'boolean'),
  m('toList', 'toList()', 'List<T>'),
];

export const MATH: Member[] = [
  m('abs', 'abs(int a)', 'int'),
  m('max', 'max(int a, int b)', 'int'),
  m('min', 'min(int a, int b)', 'int'),
  m('pow', 'pow(double a, double b)', 'double'),
  m('sqrt', 'sqrt(double a)', 'double'),
  m('floor', 'floor(double a)', 'double'),
  m('ceil', 'ceil(double a)', 'double'),
  m('round', 'round(double a)', 'long'),
  m('floorMod', 'floorMod(int x, int y)', 'int'),
  m('random', 'random()', 'double'),
];

export const INTEGER: Member[] = [
  m('parseInt', 'parseInt(String s)', 'int'),
  m('valueOf', 'valueOf(int i)', 'Integer'),
  m('toBinaryString', 'toBinaryString(int i)', 'String'),
  m('toString', 'toString(int i)', 'String'),
  m('compare', 'compare(int x, int y)', 'int'),
  m('bitCount', 'bitCount(int i)', 'int'),
  m('MAX_VALUE', 'MAX_VALUE', 'int (field)'),
  m('MIN_VALUE', 'MIN_VALUE', 'int (field)'),
];

export const COLLECTIONS: Member[] = [
  m('sort', 'sort(List list)', 'void'),
  m('reverse', 'reverse(List list)', 'void'),
  m('max', 'max(Collection c)', 'T'),
  m('min', 'min(Collection c)', 'T'),
  m('swap', 'swap(List list, int i, int j)', 'void'),
  m('frequency', 'frequency(Collection c, Object o)', 'int'),
  m('unmodifiableList', 'unmodifiableList(List list)', 'List'),
  m('emptyList', 'emptyList()', 'List'),
];

export const ARRAYS: Member[] = [
  m('sort', 'sort(T[] a)', 'void'),
  m('toString', 'toString(Object[] a)', 'String'),
  m('asList', 'asList(T... a)', 'List<T>'),
  m('fill', 'fill(int[] a, int val)', 'void'),
  m('copyOf', 'copyOf(T[] original, int newLength)', 'T[]'),
  m('stream', 'stream(T[] array)', 'Stream<T>'),
  m('equals', 'equals(Object[] a, Object[] a2)', 'boolean'),
];

/** Member tables by the base name of a declared type. */
export const TYPE_MEMBERS: Record<string, Member[]> = {
  String: STRING,
  StringBuilder: STRING_BUILDER,
  List: LIST,
  ArrayList: LIST,
  LinkedList: LIST,
  Map: MAP,
  HashMap: MAP,
  TreeMap: MAP,
  Set: SET,
  HashSet: SET,
  TreeSet: SET,
  Deque: DEQUE,
  ArrayDeque: DEQUE,
  Queue: DEQUE,
  Stream: STREAM,
  array: ARRAY,
};

/** Classes used as "Name." for static members. */
export const STATIC_CLASSES: Record<string, Member[]> = {
  Math: MATH,
  Integer: INTEGER,
  Collections: COLLECTIONS,
  Arrays: ARRAYS,
};
