# Rust Ownership and Borrowing Cheatsheet

Understanding Rust's memory model without a garbage collector comes down to three core rules:

1. Each value in Rust has a single owner variable.
2. When the owner goes out of scope, the value is dropped automatically (`Drop` trait).
3. At any given time, you can have either **one mutable reference** (`&mut T`) or **any number of immutable references** (`&T`), never both simultaneously.

Tips for avoiding borrow-checker friction:
- Prefer passing slices (`&str`, `&[T]`) instead of owned `String` or `Vec<T>` in read-only functions.
- Use `clone()` explicitly during prototyping, then optimize hot paths with lifetimes or `Cow<'a, str>`.
- For shared ownership across threads, reach for `Arc<Mutex<T>>` or `Arc<RwLock<T>>`.

Related: [[Privacy-First Architecture Notes]]
Tags: #rust #systems #memory
