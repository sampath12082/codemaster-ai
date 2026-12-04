// Hand-written member tables for common JDK types. Only the most used members are listed. These are static
// data: nothing here comes from the question, its solutions or its tests.
//
// Return types are written with the type's own parameter names (E for an element, K and V for a key and a
// value, T for a stream or optional element). The completion code substitutes the receiver's declared type
// arguments, so `Map<String, List<Integer>> m; m.get(k).` offers List members.

export interface Member {
  name: string;
  sig: string; // parameter list as written in the JDK docs, e.g. "charAt(int index)"
  returns: string;
}

const m = (name: string, sig: string, returns: string): Member => ({ name, sig, returns });

export const OBJECT: Member[] = [
  m('equals', 'equals(Object o)', 'boolean'),
  m('hashCode', 'hashCode()', 'int'),
  m('toString', 'toString()', 'String'),
  m('getClass', 'getClass()', 'Class'),
];

export const STRING: Member[] = [
  m('length', 'length()', 'int'),
  m('charAt', 'charAt(int index)', 'char'),
  m('codePointAt', 'codePointAt(int index)', 'int'),
  m('substring', 'substring(int beginIndex)', 'String'),
  m('substring', 'substring(int beginIndex, int endIndex)', 'String'),
  m('indexOf', 'indexOf(String str)', 'int'),
  m('indexOf', 'indexOf(int ch)', 'int'),
  m('indexOf', 'indexOf(String str, int fromIndex)', 'int'),
  m('lastIndexOf', 'lastIndexOf(String str)', 'int'),
  m('contains', 'contains(CharSequence s)', 'boolean'),
  m('startsWith', 'startsWith(String prefix)', 'boolean'),
  m('endsWith', 'endsWith(String suffix)', 'boolean'),
  m('equals', 'equals(Object o)', 'boolean'),
  m('equalsIgnoreCase', 'equalsIgnoreCase(String s)', 'boolean'),
  m('compareTo', 'compareTo(String s)', 'int'),
  m('compareToIgnoreCase', 'compareToIgnoreCase(String s)', 'int'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('isBlank', 'isBlank()', 'boolean'),
  m('toUpperCase', 'toUpperCase()', 'String'),
  m('toLowerCase', 'toLowerCase()', 'String'),
  m('trim', 'trim()', 'String'),
  m('strip', 'strip()', 'String'),
  m('stripLeading', 'stripLeading()', 'String'),
  m('stripTrailing', 'stripTrailing()', 'String'),
  m('split', 'split(String regex)', 'String[]'),
  m('split', 'split(String regex, int limit)', 'String[]'),
  m('replace', 'replace(CharSequence target, CharSequence replacement)', 'String'),
  m('replaceAll', 'replaceAll(String regex, String replacement)', 'String'),
  m('replaceFirst', 'replaceFirst(String regex, String replacement)', 'String'),
  m('matches', 'matches(String regex)', 'boolean'),
  m('concat', 'concat(String str)', 'String'),
  m('toCharArray', 'toCharArray()', 'char[]'),
  m('chars', 'chars()', 'IntStream'),
  m('lines', 'lines()', 'Stream<String>'),
  m('repeat', 'repeat(int count)', 'String'),
  m('intern', 'intern()', 'String'),
  m('format', 'format(String format, Object... args)', 'String'),
  m('join', 'join(CharSequence delimiter, CharSequence... elements)', 'String'),
  m('valueOf', 'valueOf(Object obj)', 'String'),
  m('hashCode', 'hashCode()', 'int'),
];

export const STRING_BUILDER: Member[] = [
  m('append', 'append(Object obj)', 'StringBuilder'),
  m('insert', 'insert(int offset, Object obj)', 'StringBuilder'),
  m('reverse', 'reverse()', 'StringBuilder'),
  m('deleteCharAt', 'deleteCharAt(int index)', 'StringBuilder'),
  m('delete', 'delete(int start, int end)', 'StringBuilder'),
  m('replace', 'replace(int start, int end, String str)', 'StringBuilder'),
  m('setCharAt', 'setCharAt(int index, char ch)', 'void'),
  m('setLength', 'setLength(int newLength)', 'void'),
  m('charAt', 'charAt(int index)', 'char'),
  m('length', 'length()', 'int'),
  m('capacity', 'capacity()', 'int'),
  m('indexOf', 'indexOf(String str)', 'int'),
  m('lastIndexOf', 'lastIndexOf(String str)', 'int'),
  m('substring', 'substring(int start)', 'String'),
  m('substring', 'substring(int start, int end)', 'String'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('toString', 'toString()', 'String'),
];

export const COLLECTION: Member[] = [
  m('add', 'add(E e)', 'boolean'),
  m('addAll', 'addAll(Collection<? extends E> c)', 'boolean'),
  m('remove', 'remove(Object o)', 'boolean'),
  m('removeAll', 'removeAll(Collection<?> c)', 'boolean'),
  m('removeIf', 'removeIf(Predicate<? super E> filter)', 'boolean'),
  m('retainAll', 'retainAll(Collection<?> c)', 'boolean'),
  m('contains', 'contains(Object o)', 'boolean'),
  m('containsAll', 'containsAll(Collection<?> c)', 'boolean'),
  m('size', 'size()', 'int'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('clear', 'clear()', 'void'),
  m('stream', 'stream()', 'Stream<E>'),
  m('parallelStream', 'parallelStream()', 'Stream<E>'),
  m('iterator', 'iterator()', 'Iterator<E>'),
  m('forEach', 'forEach(Consumer<? super E> action)', 'void'),
  m('toArray', 'toArray()', 'Object[]'),
];

export const LIST: Member[] = [
  ...COLLECTION,
  m('add', 'add(int index, E element)', 'void'),
  m('get', 'get(int index)', 'E'),
  m('set', 'set(int index, E e)', 'E'),
  m('remove', 'remove(int index)', 'E'),
  m('indexOf', 'indexOf(Object o)', 'int'),
  m('lastIndexOf', 'lastIndexOf(Object o)', 'int'),
  m('sort', 'sort(Comparator<? super E> c)', 'void'),
  m('subList', 'subList(int from, int to)', 'List<E>'),
  m('replaceAll', 'replaceAll(UnaryOperator<E> op)', 'void'),
  m('listIterator', 'listIterator()', 'ListIterator<E>'),
  m('getFirst', 'getFirst()', 'E'),
  m('getLast', 'getLast()', 'E'),
  m('removeFirst', 'removeFirst()', 'E'),
  m('removeLast', 'removeLast()', 'E'),
  m('reversed', 'reversed()', 'List<E>'),
];

export const LINKED_LIST: Member[] = [
  ...LIST,
  m('addFirst', 'addFirst(E e)', 'void'),
  m('addLast', 'addLast(E e)', 'void'),
  m('push', 'push(E e)', 'void'),
  m('pop', 'pop()', 'E'),
  m('peek', 'peek()', 'E'),
  m('peekFirst', 'peekFirst()', 'E'),
  m('peekLast', 'peekLast()', 'E'),
  m('poll', 'poll()', 'E'),
  m('pollFirst', 'pollFirst()', 'E'),
  m('pollLast', 'pollLast()', 'E'),
  m('offer', 'offer(E e)', 'boolean'),
];

export const MAP: Member[] = [
  m('put', 'put(K key, V value)', 'V'),
  m('putAll', 'putAll(Map<? extends K, ? extends V> m)', 'void'),
  m('get', 'get(Object key)', 'V'),
  m('getOrDefault', 'getOrDefault(Object key, V defaultValue)', 'V'),
  m('containsKey', 'containsKey(Object key)', 'boolean'),
  m('containsValue', 'containsValue(Object value)', 'boolean'),
  m('putIfAbsent', 'putIfAbsent(K key, V value)', 'V'),
  m('computeIfAbsent', 'computeIfAbsent(K key, Function<? super K, ? extends V> mapping)', 'V'),
  m('computeIfPresent', 'computeIfPresent(K key, BiFunction<? super K, ? super V, ? extends V> remap)', 'V'),
  m('compute', 'compute(K key, BiFunction<? super K, ? super V, ? extends V> remap)', 'V'),
  m('merge', 'merge(K key, V value, BiFunction<? super V, ? super V, ? extends V> remap)', 'V'),
  m('replace', 'replace(K key, V value)', 'V'),
  m('replaceAll', 'replaceAll(BiFunction<? super K, ? super V, ? extends V> f)', 'void'),
  m('remove', 'remove(Object key)', 'V'),
  m('keySet', 'keySet()', 'Set<K>'),
  m('values', 'values()', 'Collection<V>'),
  m('entrySet', 'entrySet()', 'Set<Map.Entry<K,V>>'),
  m('size', 'size()', 'int'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('clear', 'clear()', 'void'),
  m('forEach', 'forEach(BiConsumer<? super K, ? super V> action)', 'void'),
];

export const TREE_MAP: Member[] = [
  ...MAP,
  m('firstKey', 'firstKey()', 'K'),
  m('lastKey', 'lastKey()', 'K'),
  m('firstEntry', 'firstEntry()', 'Map.Entry<K,V>'),
  m('lastEntry', 'lastEntry()', 'Map.Entry<K,V>'),
  m('floorKey', 'floorKey(K key)', 'K'),
  m('ceilingKey', 'ceilingKey(K key)', 'K'),
  m('lowerKey', 'lowerKey(K key)', 'K'),
  m('higherKey', 'higherKey(K key)', 'K'),
  m('floorEntry', 'floorEntry(K key)', 'Map.Entry<K,V>'),
  m('ceilingEntry', 'ceilingEntry(K key)', 'Map.Entry<K,V>'),
  m('pollFirstEntry', 'pollFirstEntry()', 'Map.Entry<K,V>'),
  m('pollLastEntry', 'pollLastEntry()', 'Map.Entry<K,V>'),
  m('headMap', 'headMap(K toKey)', 'TreeMap<K,V>'),
  m('tailMap', 'tailMap(K fromKey)', 'TreeMap<K,V>'),
  m('descendingMap', 'descendingMap()', 'TreeMap<K,V>'),
];

export const MAP_ENTRY: Member[] = [
  m('getKey', 'getKey()', 'K'),
  m('getValue', 'getValue()', 'V'),
  m('setValue', 'setValue(V value)', 'V'),
  m('comparingByKey', 'comparingByKey()', 'Comparator'),
  m('comparingByValue', 'comparingByValue()', 'Comparator'),
];

export const SET: Member[] = [...COLLECTION];

export const TREE_SET: Member[] = [
  ...SET,
  m('first', 'first()', 'E'),
  m('last', 'last()', 'E'),
  m('floor', 'floor(E e)', 'E'),
  m('ceiling', 'ceiling(E e)', 'E'),
  m('lower', 'lower(E e)', 'E'),
  m('higher', 'higher(E e)', 'E'),
  m('pollFirst', 'pollFirst()', 'E'),
  m('pollLast', 'pollLast()', 'E'),
  m('headSet', 'headSet(E toElement)', 'TreeSet<E>'),
  m('tailSet', 'tailSet(E fromElement)', 'TreeSet<E>'),
  m('descendingSet', 'descendingSet()', 'TreeSet<E>'),
];

export const QUEUE: Member[] = [
  ...COLLECTION,
  m('offer', 'offer(E e)', 'boolean'),
  m('poll', 'poll()', 'E'),
  m('peek', 'peek()', 'E'),
  m('element', 'element()', 'E'),
  m('remove', 'remove()', 'E'),
];

export const DEQUE: Member[] = [
  ...QUEUE,
  m('push', 'push(E e)', 'void'),
  m('pop', 'pop()', 'E'),
  m('addFirst', 'addFirst(E e)', 'void'),
  m('addLast', 'addLast(E e)', 'void'),
  m('offerFirst', 'offerFirst(E e)', 'boolean'),
  m('offerLast', 'offerLast(E e)', 'boolean'),
  m('pollFirst', 'pollFirst()', 'E'),
  m('pollLast', 'pollLast()', 'E'),
  m('peekFirst', 'peekFirst()', 'E'),
  m('peekLast', 'peekLast()', 'E'),
  m('removeFirst', 'removeFirst()', 'E'),
  m('removeLast', 'removeLast()', 'E'),
  m('getFirst', 'getFirst()', 'E'),
  m('getLast', 'getLast()', 'E'),
  m('descendingIterator', 'descendingIterator()', 'Iterator<E>'),
];

export const ITERATOR: Member[] = [
  m('hasNext', 'hasNext()', 'boolean'),
  m('next', 'next()', 'E'),
  m('remove', 'remove()', 'void'),
];

export const ARRAY: Member[] = [m('length', 'length', 'int (field)'), m('clone', 'clone()', 'T[]')];

export const OPTIONAL: Member[] = [
  m('isPresent', 'isPresent()', 'boolean'),
  m('isEmpty', 'isEmpty()', 'boolean'),
  m('get', 'get()', 'T'),
  m('orElse', 'orElse(T other)', 'T'),
  m('orElseGet', 'orElseGet(Supplier<? extends T> supplier)', 'T'),
  m('orElseThrow', 'orElseThrow()', 'T'),
  m('ifPresent', 'ifPresent(Consumer<? super T> action)', 'void'),
  m('ifPresentOrElse', 'ifPresentOrElse(Consumer<? super T> action, Runnable emptyAction)', 'void'),
  m('map', 'map(Function<? super T, ? extends U> mapper)', 'Optional'),
  m('flatMap', 'flatMap(Function<? super T, Optional<U>> mapper)', 'Optional'),
  m('filter', 'filter(Predicate<? super T> predicate)', 'Optional<T>'),
  m('of', 'of(T value)', 'Optional<T>'),
  m('ofNullable', 'ofNullable(T value)', 'Optional<T>'),
  m('empty', 'empty()', 'Optional<T>'),
];

export const STREAM: Member[] = [
  m('filter', 'filter(Predicate<? super T> p)', 'Stream<T>'),
  m('map', 'map(Function<? super T, ? extends R> f)', 'Stream'),
  m('flatMap', 'flatMap(Function<? super T, ? extends Stream<? extends R>> f)', 'Stream'),
  m('mapToInt', 'mapToInt(ToIntFunction<? super T> f)', 'IntStream'),
  m('mapToLong', 'mapToLong(ToLongFunction<? super T> f)', 'LongStream'),
  m('mapToDouble', 'mapToDouble(ToDoubleFunction<? super T> f)', 'DoubleStream'),
  m('sorted', 'sorted()', 'Stream<T>'),
  m('sorted', 'sorted(Comparator<? super T> c)', 'Stream<T>'),
  m('distinct', 'distinct()', 'Stream<T>'),
  m('limit', 'limit(long maxSize)', 'Stream<T>'),
  m('skip', 'skip(long n)', 'Stream<T>'),
  m('peek', 'peek(Consumer<? super T> action)', 'Stream<T>'),
  m('takeWhile', 'takeWhile(Predicate<? super T> p)', 'Stream<T>'),
  m('dropWhile', 'dropWhile(Predicate<? super T> p)', 'Stream<T>'),
  m('forEach', 'forEach(Consumer<? super T> action)', 'void'),
  m('collect', 'collect(Collector<? super T, A, R> c)', 'Object'),
  m('count', 'count()', 'long'),
  m('reduce', 'reduce(T identity, BinaryOperator<T> op)', 'T'),
  m('reduce', 'reduce(BinaryOperator<T> op)', 'Optional<T>'),
  m('anyMatch', 'anyMatch(Predicate<? super T> p)', 'boolean'),
  m('allMatch', 'allMatch(Predicate<? super T> p)', 'boolean'),
  m('noneMatch', 'noneMatch(Predicate<? super T> p)', 'boolean'),
  m('findFirst', 'findFirst()', 'Optional<T>'),
  m('findAny', 'findAny()', 'Optional<T>'),
  m('min', 'min(Comparator<? super T> c)', 'Optional<T>'),
  m('max', 'max(Comparator<? super T> c)', 'Optional<T>'),
  m('toList', 'toList()', 'List<T>'),
  m('toArray', 'toArray()', 'Object[]'),
  m('parallel', 'parallel()', 'Stream<T>'),
];

export const INT_STREAM: Member[] = [
  m('sum', 'sum()', 'int'),
  m('average', 'average()', 'OptionalDouble'),
  m('min', 'min()', 'OptionalInt'),
  m('max', 'max()', 'OptionalInt'),
  m('count', 'count()', 'long'),
  m('filter', 'filter(IntPredicate p)', 'IntStream'),
  m('map', 'map(IntUnaryOperator f)', 'IntStream'),
  m('mapToObj', 'mapToObj(IntFunction<? extends U> f)', 'Stream'),
  m('boxed', 'boxed()', 'Stream<Integer>'),
  m('sorted', 'sorted()', 'IntStream'),
  m('distinct', 'distinct()', 'IntStream'),
  m('limit', 'limit(long maxSize)', 'IntStream'),
  m('skip', 'skip(long n)', 'IntStream'),
  m('forEach', 'forEach(IntConsumer action)', 'void'),
  m('anyMatch', 'anyMatch(IntPredicate p)', 'boolean'),
  m('allMatch', 'allMatch(IntPredicate p)', 'boolean'),
  m('toArray', 'toArray()', 'int[]'),
  m('reduce', 'reduce(int identity, IntBinaryOperator op)', 'int'),
  m('range', 'range(int startInclusive, int endExclusive)', 'IntStream'),
  m('rangeClosed', 'rangeClosed(int startInclusive, int endInclusive)', 'IntStream'),
  m('of', 'of(int... values)', 'IntStream'),
];

export const OPTIONAL_INT: Member[] = [
  m('isPresent', 'isPresent()', 'boolean'),
  m('getAsInt', 'getAsInt()', 'int'),
  m('orElse', 'orElse(int other)', 'int'),
  m('orElseThrow', 'orElseThrow()', 'int'),
  m('ifPresent', 'ifPresent(IntConsumer action)', 'void'),
];

export const OPTIONAL_DOUBLE: Member[] = [
  m('isPresent', 'isPresent()', 'boolean'),
  m('getAsDouble', 'getAsDouble()', 'double'),
  m('orElse', 'orElse(double other)', 'double'),
  m('orElseThrow', 'orElseThrow()', 'double'),
];

export const MATH: Member[] = [
  m('abs', 'abs(int a)', 'int'),
  m('max', 'max(int a, int b)', 'int'),
  m('min', 'min(int a, int b)', 'int'),
  m('pow', 'pow(double a, double b)', 'double'),
  m('sqrt', 'sqrt(double a)', 'double'),
  m('cbrt', 'cbrt(double a)', 'double'),
  m('floor', 'floor(double a)', 'double'),
  m('ceil', 'ceil(double a)', 'double'),
  m('round', 'round(double a)', 'long'),
  m('floorDiv', 'floorDiv(int x, int y)', 'int'),
  m('floorMod', 'floorMod(int x, int y)', 'int'),
  m('addExact', 'addExact(int x, int y)', 'int'),
  m('multiplyExact', 'multiplyExact(int x, int y)', 'int'),
  m('toIntExact', 'toIntExact(long value)', 'int'),
  m('hypot', 'hypot(double x, double y)', 'double'),
  m('log', 'log(double a)', 'double'),
  m('log10', 'log10(double a)', 'double'),
  m('exp', 'exp(double a)', 'double'),
  m('signum', 'signum(double d)', 'double'),
  m('random', 'random()', 'double'),
  m('PI', 'PI', 'double (field)'),
  m('E', 'E', 'double (field)'),
];

export const INTEGER: Member[] = [
  m('parseInt', 'parseInt(String s)', 'int'),
  m('parseInt', 'parseInt(String s, int radix)', 'int'),
  m('valueOf', 'valueOf(int i)', 'Integer'),
  m('toBinaryString', 'toBinaryString(int i)', 'String'),
  m('toHexString', 'toHexString(int i)', 'String'),
  m('toString', 'toString(int i)', 'String'),
  m('compare', 'compare(int x, int y)', 'int'),
  m('bitCount', 'bitCount(int i)', 'int'),
  m('max', 'max(int a, int b)', 'int'),
  m('min', 'min(int a, int b)', 'int'),
  m('sum', 'sum(int a, int b)', 'int'),
  m('signum', 'signum(int i)', 'int'),
  m('MAX_VALUE', 'MAX_VALUE', 'int (field)'),
  m('MIN_VALUE', 'MIN_VALUE', 'int (field)'),
];

export const LONG: Member[] = [
  m('parseLong', 'parseLong(String s)', 'long'),
  m('valueOf', 'valueOf(long l)', 'Long'),
  m('toString', 'toString(long l)', 'String'),
  m('compare', 'compare(long x, long y)', 'int'),
  m('max', 'max(long a, long b)', 'long'),
  m('min', 'min(long a, long b)', 'long'),
  m('sum', 'sum(long a, long b)', 'long'),
  m('bitCount', 'bitCount(long i)', 'int'),
  m('MAX_VALUE', 'MAX_VALUE', 'long (field)'),
  m('MIN_VALUE', 'MIN_VALUE', 'long (field)'),
];

export const DOUBLE: Member[] = [
  m('parseDouble', 'parseDouble(String s)', 'double'),
  m('valueOf', 'valueOf(double d)', 'Double'),
  m('toString', 'toString(double d)', 'String'),
  m('compare', 'compare(double d1, double d2)', 'int'),
  m('isNaN', 'isNaN(double v)', 'boolean'),
  m('isInfinite', 'isInfinite(double v)', 'boolean'),
  m('max', 'max(double a, double b)', 'double'),
  m('min', 'min(double a, double b)', 'double'),
  m('sum', 'sum(double a, double b)', 'double'),
  m('MAX_VALUE', 'MAX_VALUE', 'double (field)'),
  m('MIN_VALUE', 'MIN_VALUE', 'double (field)'),
  m('POSITIVE_INFINITY', 'POSITIVE_INFINITY', 'double (field)'),
  m('NaN', 'NaN', 'double (field)'),
];

export const BOOLEAN: Member[] = [
  m('parseBoolean', 'parseBoolean(String s)', 'boolean'),
  m('valueOf', 'valueOf(boolean b)', 'Boolean'),
  m('toString', 'toString(boolean b)', 'String'),
  m('TRUE', 'TRUE', 'Boolean (field)'),
  m('FALSE', 'FALSE', 'Boolean (field)'),
];

export const CHARACTER: Member[] = [
  m('isDigit', 'isDigit(char ch)', 'boolean'),
  m('isLetter', 'isLetter(char ch)', 'boolean'),
  m('isLetterOrDigit', 'isLetterOrDigit(char ch)', 'boolean'),
  m('isAlphabetic', 'isAlphabetic(int codePoint)', 'boolean'),
  m('isUpperCase', 'isUpperCase(char ch)', 'boolean'),
  m('isLowerCase', 'isLowerCase(char ch)', 'boolean'),
  m('isWhitespace', 'isWhitespace(char ch)', 'boolean'),
  m('toUpperCase', 'toUpperCase(char ch)', 'char'),
  m('toLowerCase', 'toLowerCase(char ch)', 'char'),
  m('getNumericValue', 'getNumericValue(char ch)', 'int'),
  m('digit', 'digit(char ch, int radix)', 'int'),
  m('forDigit', 'forDigit(int digit, int radix)', 'char'),
  m('valueOf', 'valueOf(char c)', 'Character'),
  m('toString', 'toString(char c)', 'String'),
  m('compare', 'compare(char x, char y)', 'int'),
];

export const COLLECTIONS: Member[] = [
  m('sort', 'sort(List<T> list)', 'void'),
  m('sort', 'sort(List<T> list, Comparator<? super T> c)', 'void'),
  m('reverse', 'reverse(List<?> list)', 'void'),
  m('shuffle', 'shuffle(List<?> list)', 'void'),
  m('max', 'max(Collection<? extends T> c)', 'T'),
  m('min', 'min(Collection<? extends T> c)', 'T'),
  m('swap', 'swap(List<?> list, int i, int j)', 'void'),
  m('frequency', 'frequency(Collection<?> c, Object o)', 'int'),
  m('binarySearch', 'binarySearch(List<? extends T> list, T key)', 'int'),
  m('unmodifiableList', 'unmodifiableList(List<? extends T> list)', 'List'),
  m('unmodifiableMap', 'unmodifiableMap(Map<? extends K, ? extends V> m)', 'Map'),
  m('synchronizedList', 'synchronizedList(List<T> list)', 'List'),
  m('emptyList', 'emptyList()', 'List'),
  m('emptyMap', 'emptyMap()', 'Map'),
  m('singletonList', 'singletonList(T o)', 'List'),
  m('reverseOrder', 'reverseOrder()', 'Comparator'),
  m('nCopies', 'nCopies(int n, T o)', 'List'),
  m('addAll', 'addAll(Collection<? super T> c, T... elements)', 'boolean'),
];

export const ARRAYS: Member[] = [
  m('sort', 'sort(int[] a)', 'void'),
  m('sort', 'sort(T[] a, Comparator<? super T> c)', 'void'),
  m('toString', 'toString(int[] a)', 'String'),
  m('deepToString', 'deepToString(Object[] a)', 'String'),
  m('asList', 'asList(T... a)', 'List'),
  m('fill', 'fill(int[] a, int val)', 'void'),
  m('copyOf', 'copyOf(int[] original, int newLength)', 'int[]'),
  m('copyOfRange', 'copyOfRange(int[] original, int from, int to)', 'int[]'),
  m('stream', 'stream(int[] array)', 'IntStream'),
  m('equals', 'equals(int[] a, int[] a2)', 'boolean'),
  m('deepEquals', 'deepEquals(Object[] a1, Object[] a2)', 'boolean'),
  m('hashCode', 'hashCode(int[] a)', 'int'),
  m('binarySearch', 'binarySearch(int[] a, int key)', 'int'),
  m('setAll', 'setAll(int[] array, IntUnaryOperator generator)', 'void'),
];

export const OBJECTS: Member[] = [
  m('equals', 'equals(Object a, Object b)', 'boolean'),
  m('hash', 'hash(Object... values)', 'int'),
  m('hashCode', 'hashCode(Object o)', 'int'),
  m('requireNonNull', 'requireNonNull(T obj)', 'T'),
  m('requireNonNull', 'requireNonNull(T obj, String message)', 'T'),
  m('isNull', 'isNull(Object obj)', 'boolean'),
  m('nonNull', 'nonNull(Object obj)', 'boolean'),
  m('toString', 'toString(Object o)', 'String'),
  m('requireNonNullElse', 'requireNonNullElse(T obj, T defaultObj)', 'T'),
];

export const LIST_STATICS: Member[] = [
  m('of', 'of(E... elements)', 'List'),
  m('copyOf', 'copyOf(Collection<? extends E> coll)', 'List'),
];
export const SET_STATICS: Member[] = [
  m('of', 'of(E... elements)', 'Set'),
  m('copyOf', 'copyOf(Collection<? extends E> coll)', 'Set'),
];
export const MAP_STATICS: Member[] = [
  m('of', 'of(K k1, V v1, ...)', 'Map'),
  m('entry', 'entry(K k, V v)', 'Map.Entry'),
  m('ofEntries', 'ofEntries(Map.Entry<? extends K, ? extends V>... entries)', 'Map'),
  m('copyOf', 'copyOf(Map<? extends K, ? extends V> map)', 'Map'),
];

export const COLLECTORS: Member[] = [
  m('toList', 'toList()', 'Collector'),
  m('toSet', 'toSet()', 'Collector'),
  m('toMap', 'toMap(Function keyMapper, Function valueMapper)', 'Collector'),
  m('groupingBy', 'groupingBy(Function classifier)', 'Collector'),
  m('partitioningBy', 'partitioningBy(Predicate predicate)', 'Collector'),
  m('counting', 'counting()', 'Collector'),
  m('joining', 'joining(CharSequence delimiter)', 'Collector'),
  m('summingInt', 'summingInt(ToIntFunction mapper)', 'Collector'),
  m('averagingInt', 'averagingInt(ToIntFunction mapper)', 'Collector'),
  m('mapping', 'mapping(Function mapper, Collector downstream)', 'Collector'),
  m('toCollection', 'toCollection(Supplier collectionFactory)', 'Collector'),
];

export const STREAM_STATICS: Member[] = [
  m('of', 'of(T... values)', 'Stream'),
  m('iterate', 'iterate(T seed, UnaryOperator<T> f)', 'Stream'),
  m('generate', 'generate(Supplier<? extends T> s)', 'Stream'),
  m('empty', 'empty()', 'Stream'),
  m('concat', 'concat(Stream a, Stream b)', 'Stream'),
];

export const SYSTEM: Member[] = [
  m('out', 'out', 'PrintStream (field)'),
  m('err', 'err', 'PrintStream (field)'),
  m('in', 'in', 'InputStream (field)'),
  m('currentTimeMillis', 'currentTimeMillis()', 'long'),
  m('nanoTime', 'nanoTime()', 'long'),
  m('arraycopy', 'arraycopy(Object src, int srcPos, Object dest, int destPos, int length)', 'void'),
  m('lineSeparator', 'lineSeparator()', 'String'),
  m('getProperty', 'getProperty(String key)', 'String'),
  m('getenv', 'getenv(String name)', 'String'),
  m('identityHashCode', 'identityHashCode(Object x)', 'int'),
  m('exit', 'exit(int status)', 'void'),
];

export const PRINT_STREAM: Member[] = [
  m('println', 'println(Object x)', 'void'),
  m('println', 'println()', 'void'),
  m('print', 'print(Object x)', 'void'),
  m('printf', 'printf(String format, Object... args)', 'PrintStream'),
  m('format', 'format(String format, Object... args)', 'PrintStream'),
  m('flush', 'flush()', 'void'),
];

export const THREAD: Member[] = [
  m('start', 'start()', 'void'),
  m('run', 'run()', 'void'),
  m('join', 'join()', 'void'),
  m('join', 'join(long millis)', 'void'),
  m('interrupt', 'interrupt()', 'void'),
  m('isInterrupted', 'isInterrupted()', 'boolean'),
  m('isAlive', 'isAlive()', 'boolean'),
  m('isDaemon', 'isDaemon()', 'boolean'),
  m('setDaemon', 'setDaemon(boolean on)', 'void'),
  m('getName', 'getName()', 'String'),
  m('setName', 'setName(String name)', 'void'),
  m('getState', 'getState()', 'Thread.State'),
  m('currentThread', 'currentThread()', 'Thread'),
  m('sleep', 'sleep(long millis)', 'void'),
  m('interrupted', 'interrupted()', 'boolean'),
  m('ofVirtual', 'ofVirtual()', 'Thread.Builder'),
  m('startVirtualThread', 'startVirtualThread(Runnable task)', 'Thread'),
];

export const ATOMIC_INTEGER: Member[] = [
  m('get', 'get()', 'int'),
  m('set', 'set(int newValue)', 'void'),
  m('incrementAndGet', 'incrementAndGet()', 'int'),
  m('getAndIncrement', 'getAndIncrement()', 'int'),
  m('decrementAndGet', 'decrementAndGet()', 'int'),
  m('addAndGet', 'addAndGet(int delta)', 'int'),
  m('getAndAdd', 'getAndAdd(int delta)', 'int'),
  m('compareAndSet', 'compareAndSet(int expect, int update)', 'boolean'),
  m('updateAndGet', 'updateAndGet(IntUnaryOperator f)', 'int'),
  m('accumulateAndGet', 'accumulateAndGet(int x, IntBinaryOperator f)', 'int'),
];

export const ATOMIC_LONG: Member[] = ATOMIC_INTEGER.map((x) => ({
  ...x,
  sig: x.sig.replace(/\bint\b/g, 'long'),
  returns: x.returns === 'int' ? 'long' : x.returns,
}));

export const EXECUTOR_SERVICE: Member[] = [
  m('submit', 'submit(Callable<T> task)', 'Future'),
  m('execute', 'execute(Runnable command)', 'void'),
  m('invokeAll', 'invokeAll(Collection<? extends Callable<T>> tasks)', 'List'),
  m('shutdown', 'shutdown()', 'void'),
  m('shutdownNow', 'shutdownNow()', 'List<Runnable>'),
  m('awaitTermination', 'awaitTermination(long timeout, TimeUnit unit)', 'boolean'),
  m('isShutdown', 'isShutdown()', 'boolean'),
  m('isTerminated', 'isTerminated()', 'boolean'),
  m('close', 'close()', 'void'),
];

export const EXECUTORS: Member[] = [
  m('newFixedThreadPool', 'newFixedThreadPool(int nThreads)', 'ExecutorService'),
  m('newCachedThreadPool', 'newCachedThreadPool()', 'ExecutorService'),
  m('newSingleThreadExecutor', 'newSingleThreadExecutor()', 'ExecutorService'),
  m('newVirtualThreadPerTaskExecutor', 'newVirtualThreadPerTaskExecutor()', 'ExecutorService'),
  m('newScheduledThreadPool', 'newScheduledThreadPool(int corePoolSize)', 'ScheduledExecutorService'),
  m('newWorkStealingPool', 'newWorkStealingPool()', 'ExecutorService'),
];

export const FUTURE: Member[] = [
  m('get', 'get()', 'T'),
  m('get', 'get(long timeout, TimeUnit unit)', 'T'),
  m('cancel', 'cancel(boolean mayInterruptIfRunning)', 'boolean'),
  m('isDone', 'isDone()', 'boolean'),
  m('isCancelled', 'isCancelled()', 'boolean'),
];

export const COMPLETABLE_FUTURE: Member[] = [
  ...FUTURE,
  m('join', 'join()', 'T'),
  m('thenApply', 'thenApply(Function<? super T, ? extends U> fn)', 'CompletableFuture'),
  m('thenAccept', 'thenAccept(Consumer<? super T> action)', 'CompletableFuture<Void>'),
  m('thenCompose', 'thenCompose(Function<? super T, CompletableFuture<U>> fn)', 'CompletableFuture'),
  m('thenCombine', 'thenCombine(CompletionStage<U> other, BiFunction fn)', 'CompletableFuture'),
  m('exceptionally', 'exceptionally(Function<Throwable, ? extends T> fn)', 'CompletableFuture<T>'),
  m('handle', 'handle(BiFunction<? super T, Throwable, ? extends U> fn)', 'CompletableFuture'),
  m('complete', 'complete(T value)', 'boolean'),
  m('completeExceptionally', 'completeExceptionally(Throwable ex)', 'boolean'),
  m('supplyAsync', 'supplyAsync(Supplier<U> supplier)', 'CompletableFuture'),
  m('runAsync', 'runAsync(Runnable runnable)', 'CompletableFuture<Void>'),
  m('allOf', 'allOf(CompletableFuture<?>... cfs)', 'CompletableFuture<Void>'),
  m('anyOf', 'anyOf(CompletableFuture<?>... cfs)', 'CompletableFuture<Object>'),
  m('completedFuture', 'completedFuture(U value)', 'CompletableFuture'),
];

export const LOCK: Member[] = [
  m('lock', 'lock()', 'void'),
  m('unlock', 'unlock()', 'void'),
  m('tryLock', 'tryLock()', 'boolean'),
  m('tryLock', 'tryLock(long time, TimeUnit unit)', 'boolean'),
  m('lockInterruptibly', 'lockInterruptibly()', 'void'),
  m('newCondition', 'newCondition()', 'Condition'),
];

export const CONDITION: Member[] = [
  m('await', 'await()', 'void'),
  m('signal', 'signal()', 'void'),
  m('signalAll', 'signalAll()', 'void'),
];

export const COUNT_DOWN_LATCH: Member[] = [
  m('countDown', 'countDown()', 'void'),
  m('await', 'await()', 'void'),
  m('getCount', 'getCount()', 'long'),
];

export const SEMAPHORE: Member[] = [
  m('acquire', 'acquire()', 'void'),
  m('release', 'release()', 'void'),
  m('tryAcquire', 'tryAcquire()', 'boolean'),
  m('availablePermits', 'availablePermits()', 'int'),
];

export const RANDOM: Member[] = [
  m('nextInt', 'nextInt()', 'int'),
  m('nextInt', 'nextInt(int bound)', 'int'),
  m('nextLong', 'nextLong()', 'long'),
  m('nextDouble', 'nextDouble()', 'double'),
  m('nextBoolean', 'nextBoolean()', 'boolean'),
  m('ints', 'ints(long streamSize, int origin, int bound)', 'IntStream'),
];

export const BIG_INTEGER: Member[] = [
  m('add', 'add(BigInteger val)', 'BigInteger'),
  m('subtract', 'subtract(BigInteger val)', 'BigInteger'),
  m('multiply', 'multiply(BigInteger val)', 'BigInteger'),
  m('divide', 'divide(BigInteger val)', 'BigInteger'),
  m('mod', 'mod(BigInteger m)', 'BigInteger'),
  m('pow', 'pow(int exponent)', 'BigInteger'),
  m('compareTo', 'compareTo(BigInteger val)', 'int'),
  m('intValue', 'intValue()', 'int'),
  m('longValue', 'longValue()', 'long'),
  m('valueOf', 'valueOf(long val)', 'BigInteger'),
  m('ZERO', 'ZERO', 'BigInteger (field)'),
  m('ONE', 'ONE', 'BigInteger (field)'),
  m('TEN', 'TEN', 'BigInteger (field)'),
];

export const BIG_DECIMAL: Member[] = [
  m('add', 'add(BigDecimal augend)', 'BigDecimal'),
  m('subtract', 'subtract(BigDecimal subtrahend)', 'BigDecimal'),
  m('multiply', 'multiply(BigDecimal multiplicand)', 'BigDecimal'),
  m('divide', 'divide(BigDecimal divisor, int scale, RoundingMode mode)', 'BigDecimal'),
  m('setScale', 'setScale(int newScale, RoundingMode mode)', 'BigDecimal'),
  m('compareTo', 'compareTo(BigDecimal val)', 'int'),
  m('valueOf', 'valueOf(double val)', 'BigDecimal'),
  m('doubleValue', 'doubleValue()', 'double'),
  m('ZERO', 'ZERO', 'BigDecimal (field)'),
  m('ONE', 'ONE', 'BigDecimal (field)'),
];

export const COMPARATOR: Member[] = [
  m('compare', 'compare(T o1, T o2)', 'int'),
  m('reversed', 'reversed()', 'Comparator<T>'),
  m('thenComparing', 'thenComparing(Comparator<? super T> other)', 'Comparator<T>'),
  m('thenComparingInt', 'thenComparingInt(ToIntFunction<? super T> keyExtractor)', 'Comparator<T>'),
  m('comparing', 'comparing(Function<? super T, ? extends U> keyExtractor)', 'Comparator'),
  m('comparingInt', 'comparingInt(ToIntFunction<? super T> keyExtractor)', 'Comparator'),
  m('naturalOrder', 'naturalOrder()', 'Comparator'),
  m('reverseOrder', 'reverseOrder()', 'Comparator'),
];

export const FUNCTION_LIKE: Record<string, Member[]> = {
  Function: [m('apply', 'apply(T t)', 'R'), m('andThen', 'andThen(Function after)', 'Function'), m('compose', 'compose(Function before)', 'Function'), m('identity', 'identity()', 'Function')],
  BiFunction: [m('apply', 'apply(T t, U u)', 'R'), m('andThen', 'andThen(Function after)', 'BiFunction')],
  Supplier: [m('get', 'get()', 'T')],
  Consumer: [m('accept', 'accept(T t)', 'void'), m('andThen', 'andThen(Consumer after)', 'Consumer<T>')],
  BiConsumer: [m('accept', 'accept(T t, U u)', 'void')],
  Predicate: [m('test', 'test(T t)', 'boolean'), m('and', 'and(Predicate other)', 'Predicate<T>'), m('or', 'or(Predicate other)', 'Predicate<T>'), m('negate', 'negate()', 'Predicate<T>')],
  UnaryOperator: [m('apply', 'apply(T t)', 'T'), m('andThen', 'andThen(Function after)', 'Function')],
  BinaryOperator: [m('apply', 'apply(T t, T u)', 'T')],
  Runnable: [m('run', 'run()', 'void')],
  Callable: [m('call', 'call()', 'V')],
};

/** The type parameters of a generic type, in declaration order. Used to substitute declared type arguments. */
export const TYPE_PARAMS: Record<string, string[]> = {
  List: ['E'], ArrayList: ['E'], LinkedList: ['E'], Collection: ['E'], Set: ['E'], HashSet: ['E'], LinkedHashSet: ['E'],
  TreeSet: ['E'], Queue: ['E'], Deque: ['E'], ArrayDeque: ['E'], PriorityQueue: ['E'], Iterator: ['E'], ListIterator: ['E'],
  Map: ['K', 'V'], HashMap: ['K', 'V'], TreeMap: ['K', 'V'], LinkedHashMap: ['K', 'V'], ConcurrentHashMap: ['K', 'V'], Entry: ['K', 'V'],
  'Map.Entry': ['K', 'V'], Stream: ['T'], Optional: ['T'], Future: ['T'], CompletableFuture: ['T'], Comparator: ['T'],
  Function: ['T', 'R'], BiFunction: ['T', 'U', 'R'], Supplier: ['T'], Consumer: ['T'], BiConsumer: ['T', 'U'], Predicate: ['T'],
  UnaryOperator: ['T'], BinaryOperator: ['T'], Callable: ['V'],
};

/** Member tables by the base name of a declared type. */
export const TYPE_MEMBERS: Record<string, Member[]> = {
  String: STRING,
  StringBuilder: STRING_BUILDER,
  StringBuffer: STRING_BUILDER,
  Collection: COLLECTION,
  List: LIST,
  ArrayList: LIST,
  LinkedList: LINKED_LIST,
  Map: MAP,
  HashMap: MAP,
  LinkedHashMap: MAP,
  ConcurrentHashMap: MAP,
  TreeMap: TREE_MAP,
  Entry: MAP_ENTRY,
  'Map.Entry': MAP_ENTRY,
  Set: SET,
  HashSet: SET,
  LinkedHashSet: SET,
  TreeSet: TREE_SET,
  Deque: DEQUE,
  ArrayDeque: DEQUE,
  Queue: QUEUE,
  PriorityQueue: QUEUE,
  Iterator: ITERATOR,
  ListIterator: ITERATOR,
  Optional: OPTIONAL,
  OptionalInt: OPTIONAL_INT,
  OptionalDouble: OPTIONAL_DOUBLE,
  Stream: STREAM,
  IntStream: INT_STREAM,
  array: ARRAY,
  PrintStream: PRINT_STREAM,
  Thread: THREAD,
  AtomicInteger: ATOMIC_INTEGER,
  AtomicLong: ATOMIC_LONG,
  ExecutorService: EXECUTOR_SERVICE,
  ScheduledExecutorService: EXECUTOR_SERVICE,
  Future: FUTURE,
  CompletableFuture: COMPLETABLE_FUTURE,
  Lock: LOCK,
  ReentrantLock: LOCK,
  Condition: CONDITION,
  CountDownLatch: COUNT_DOWN_LATCH,
  Semaphore: SEMAPHORE,
  Random: RANDOM,
  BigInteger: BIG_INTEGER,
  BigDecimal: BIG_DECIMAL,
  Comparator: COMPARATOR,
  ...FUNCTION_LIKE,
};

/** Classes used as "Name." for static members. */
export const STATIC_CLASSES: Record<string, Member[]> = {
  Math: MATH,
  Integer: INTEGER,
  Long: LONG,
  Double: DOUBLE,
  Boolean: BOOLEAN,
  Character: CHARACTER,
  String: STRING,
  Collections: COLLECTIONS,
  Arrays: ARRAYS,
  Objects: OBJECTS,
  List: LIST_STATICS,
  Set: SET_STATICS,
  Map: MAP_STATICS,
  Collectors: COLLECTORS,
  Stream: STREAM_STATICS,
  IntStream: INT_STREAM,
  System: SYSTEM,
  Thread: THREAD,
  Executors: EXECUTORS,
  CompletableFuture: COMPLETABLE_FUTURE,
  Comparator: COMPARATOR,
  Optional: OPTIONAL,
  BigInteger: BIG_INTEGER,
  BigDecimal: BIG_DECIMAL,
  Function: FUNCTION_LIKE.Function,
};

/** Class and interface names offered while typing a type, and after `new`. [name, package, instantiable] */
export const CLASS_NAMES: ReadonlyArray<readonly [string, string, boolean]> = [
  ['String', 'java.lang', true], ['StringBuilder', 'java.lang', true], ['StringBuffer', 'java.lang', true],
  ['Math', 'java.lang', false], ['System', 'java.lang', false], ['Object', 'java.lang', true], ['Integer', 'java.lang', false],
  ['Long', 'java.lang', false], ['Double', 'java.lang', false], ['Float', 'java.lang', false], ['Short', 'java.lang', false],
  ['Byte', 'java.lang', false], ['Boolean', 'java.lang', false], ['Character', 'java.lang', false], ['Number', 'java.lang', false],
  ['Thread', 'java.lang', true], ['Runnable', 'java.lang', false], ['Iterable', 'java.lang', false], ['Comparable', 'java.lang', false],
  ['CharSequence', 'java.lang', false], ['Exception', 'java.lang', true], ['RuntimeException', 'java.lang', true],
  ['Error', 'java.lang', true], ['Throwable', 'java.lang', true], ['IllegalArgumentException', 'java.lang', true],
  ['IllegalStateException', 'java.lang', true], ['NullPointerException', 'java.lang', true],
  ['ArithmeticException', 'java.lang', true], ['IndexOutOfBoundsException', 'java.lang', true],
  ['ArrayIndexOutOfBoundsException', 'java.lang', true], ['ClassCastException', 'java.lang', true],
  ['NumberFormatException', 'java.lang', true], ['UnsupportedOperationException', 'java.lang', true],
  ['InterruptedException', 'java.lang', true], ['StackOverflowError', 'java.lang', true], ['OutOfMemoryError', 'java.lang', true],
  ['AutoCloseable', 'java.lang', false], ['Record', 'java.lang', false], ['Enum', 'java.lang', false], ['ThreadLocal', 'java.lang', true],
  ['List', 'java.util', false], ['ArrayList', 'java.util', true], ['LinkedList', 'java.util', true], ['Map', 'java.util', false],
  ['HashMap', 'java.util', true], ['LinkedHashMap', 'java.util', true], ['TreeMap', 'java.util', true], ['Set', 'java.util', false],
  ['HashSet', 'java.util', true], ['LinkedHashSet', 'java.util', true], ['TreeSet', 'java.util', true], ['Queue', 'java.util', false],
  ['Deque', 'java.util', false], ['ArrayDeque', 'java.util', true], ['PriorityQueue', 'java.util', true], ['Stack', 'java.util', true],
  ['Vector', 'java.util', true], ['Collection', 'java.util', false], ['Collections', 'java.util', false], ['Arrays', 'java.util', false],
  ['Objects', 'java.util', false], ['Optional', 'java.util', false], ['OptionalInt', 'java.util', false], ['OptionalDouble', 'java.util', false],
  ['Iterator', 'java.util', false], ['ListIterator', 'java.util', false], ['Comparator', 'java.util', false], ['Random', 'java.util', true],
  ['Scanner', 'java.util', true], ['StringJoiner', 'java.util', true], ['BitSet', 'java.util', true], ['EnumMap', 'java.util', true],
  ['EnumSet', 'java.util', false], ['UUID', 'java.util', false], ['NoSuchElementException', 'java.util', true],
  ['ConcurrentModificationException', 'java.util', true], ['SortedMap', 'java.util', false], ['NavigableMap', 'java.util', false],
  ['SortedSet', 'java.util', false], ['NavigableSet', 'java.util', false], ['IdentityHashMap', 'java.util', true], ['WeakHashMap', 'java.util', true],
  ['Stream', 'java.util.stream', false], ['IntStream', 'java.util.stream', false], ['LongStream', 'java.util.stream', false],
  ['DoubleStream', 'java.util.stream', false], ['Collectors', 'java.util.stream', false], ['Collector', 'java.util.stream', false],
  ['Function', 'java.util.function', false], ['BiFunction', 'java.util.function', false], ['Supplier', 'java.util.function', false],
  ['Consumer', 'java.util.function', false], ['BiConsumer', 'java.util.function', false], ['Predicate', 'java.util.function', false],
  ['BiPredicate', 'java.util.function', false], ['UnaryOperator', 'java.util.function', false], ['BinaryOperator', 'java.util.function', false],
  ['IntFunction', 'java.util.function', false], ['IntPredicate', 'java.util.function', false], ['IntUnaryOperator', 'java.util.function', false],
  ['IntBinaryOperator', 'java.util.function', false], ['ToIntFunction', 'java.util.function', false],
  ['ExecutorService', 'java.util.concurrent', false], ['Executors', 'java.util.concurrent', false], ['Executor', 'java.util.concurrent', false],
  ['ScheduledExecutorService', 'java.util.concurrent', false], ['Future', 'java.util.concurrent', false],
  ['CompletableFuture', 'java.util.concurrent', true], ['Callable', 'java.util.concurrent', false], ['TimeUnit', 'java.util.concurrent', false],
  ['ConcurrentHashMap', 'java.util.concurrent', true], ['ConcurrentLinkedQueue', 'java.util.concurrent', true],
  ['CopyOnWriteArrayList', 'java.util.concurrent', true], ['BlockingQueue', 'java.util.concurrent', false],
  ['LinkedBlockingQueue', 'java.util.concurrent', true], ['ArrayBlockingQueue', 'java.util.concurrent', true],
  ['CountDownLatch', 'java.util.concurrent', true], ['CyclicBarrier', 'java.util.concurrent', true], ['Semaphore', 'java.util.concurrent', true],
  ['ForkJoinPool', 'java.util.concurrent', true], ['RecursiveTask', 'java.util.concurrent', false], ['ThreadLocalRandom', 'java.util.concurrent', false],
  ['AtomicInteger', 'java.util.concurrent.atomic', true], ['AtomicLong', 'java.util.concurrent.atomic', true],
  ['AtomicBoolean', 'java.util.concurrent.atomic', true], ['AtomicReference', 'java.util.concurrent.atomic', true],
  ['LongAdder', 'java.util.concurrent.atomic', true], ['Lock', 'java.util.concurrent.locks', false], ['ReentrantLock', 'java.util.concurrent.locks', true],
  ['ReentrantReadWriteLock', 'java.util.concurrent.locks', true], ['Condition', 'java.util.concurrent.locks', false],
  ['BigInteger', 'java.math', true], ['BigDecimal', 'java.math', true], ['RoundingMode', 'java.math', false],
  ['LocalDate', 'java.time', false], ['LocalDateTime', 'java.time', false], ['Instant', 'java.time', false], ['Duration', 'java.time', false],
  ['ZonedDateTime', 'java.time', false], ['Pattern', 'java.util.regex', false], ['Matcher', 'java.util.regex', false],
  ['Files', 'java.nio.file', false], ['Path', 'java.nio.file', false], ['Paths', 'java.nio.file', false],
  ['IOException', 'java.io', true], ['UncheckedIOException', 'java.io', true], ['PrintStream', 'java.io', false],
  ['BufferedReader', 'java.io', true], ['InputStreamReader', 'java.io', true], ['File', 'java.io', true],
];
