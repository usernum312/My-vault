---
Categories:
  - "[[Technical Doc's|Technical Doc's]]"
Topic: "Tech doc: Working with the JavaScript development environment in MacroDroid"
icon: lucide-code-2
---
### 1. Runtime Environment Specifications (Environment)
 * **Engine used:** JetPack JavascriptEngine (runs inside an Android environment).
 * **Compatibility version:** It is preferable to use older, stable EcmaScript standards, avoiding newer variable declarations such as let or const in some strict cases, and relying on var to avoid *Strict Mode* errors.

### 2. Common Restrictions and Issues
When writing any code for this environment, the following must be strictly observed:
 * **No Regex Literals:** The app's engine interprets the double slash // as a comment, even if it is inside quotation marks or Regex code (such as /regex/g). **Solution:** Always build regular expressions using the safe string-based object:
   ```javascript
   var reg = new RegExp('pattern', 'g'); 
   ```
 * **Securing multi-line text:** When calling a MacroDroid variable that contains multiple lines or quotation marks, use backticks (Template Literals) to prevent the code from breaking:
   ```javascript
   var txt = `{lv=variable_name}`;
   ```
 * **Function output:** The environment does not support a normal return at the end of the file. Instead, it relies exclusively on the app's own function to pass data to the target variables:
   ```javascript
   mdOutput(variable);
   ```

### 3. Format for Future Requests (Template)
When you need new code, you can phrase your request in this direct format to ensure you get code that works on the first try:
> **Request:** ...
> **Target environment information:**
>  1. **Input variable:** Variable name {lv=variable name} (spaces in the variable name are not a problem).
>  2. **Output variable:** Target variable name and its type (String or Array).
>  3. **Engine conditions:** (Apply JetPack Engine restrictions: no comments, no direct // symbols, use var).